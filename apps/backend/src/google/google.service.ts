import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AppSettingService } from 'src/app-setting/app-setting.service';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGoogleRepository } from './repositories/prisma/prisma-google-repository';
import { GoogleKind } from './googleKinds';
import { RunScope } from './clients/gmailClient';
import { CreateEmailRuleDto, UpdateEmailRuleDto } from './dto/email-rule.dto';
import { GoogleCallbackDto, UpdateGoogleConnectionDto } from './dto/google.dto';
import { findGoogleConnections } from './helpers/findGoogleConnections';
import { findGoogleConnection } from './helpers/findGoogleConnection';
import { startGoogleConnect } from './helpers/startGoogleConnect';
import { finishGoogleConnect } from './helpers/finishGoogleConnect';
import { updateGoogleConnection } from './helpers/updateGoogleConnection';
import { deleteGoogleConnection } from './helpers/deleteGoogleConnection';
import { googleAccessToken } from './helpers/googleAccessToken';
import { assertGoogleAccess } from './helpers/assertGoogleAccess';
import { findGoogleConnectionOfCompany } from './helpers/findGoogleConnectionOfCompany';
import { emailRuleFields } from './helpers/rules/emailRuleFields';
import { emailRuleView } from './helpers/rules/emailRuleView';
import { previewEmailRule } from './helpers/rules/previewEmailRule';
import {
  runEmailRules,
  RunEmailRulesResult,
} from './helpers/rules/runEmailRules';

/** As contas Google das empresas (Gmail, Drive, Tasks) e as regras do Gmail. */
@Injectable()
export class GoogleService {
  /** Uma volta das regras de cada vez por conta: a do workflow e a do botão não se cruzam. */
  private readonly running = new Map<string, Promise<RunEmailRulesResult>>();

  constructor(
    private readonly repository: PrismaGoogleRepository,
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly settings: AppSettingService,
    private readonly jwt: JwtService,
  ) {}

  private config = () => this.settings.googleOAuthConfig();

  connections(userId: string, companyId: string, kind?: string) {
    return findGoogleConnections(
      userId,
      companyId,
      kind,
      this.repository,
      this.companyRepository,
    );
  }

  connection(userId: string, companyId: string, id: string) {
    return findGoogleConnection(
      userId,
      companyId,
      id,
      this.repository,
      this.companyRepository,
      this.config,
    );
  }

  async connect(userId: string, companyId: string, kind: GoogleKind) {
    return startGoogleConnect(
      userId,
      companyId,
      kind,
      this.jwt,
      await this.config(),
      this.companyRepository,
    );
  }

  callback(userId: string, dto: GoogleCallbackDto) {
    return finishGoogleConnect(
      userId,
      dto,
      this.jwt,
      this.config,
      this.repository,
      this.companyRepository,
    );
  }

  updateConnection(
    userId: string,
    companyId: string,
    id: string,
    dto: UpdateGoogleConnectionDto,
  ) {
    return updateGoogleConnection(
      userId,
      companyId,
      id,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  deleteConnection(userId: string, companyId: string, id: string) {
    return deleteGoogleConnection(
      userId,
      companyId,
      id,
      this.repository,
      this.companyRepository,
    );
  }

  // ── Regras do Gmail ──

  private async gmailConnection(
    userId: string,
    companyId: string,
    connectionId: string,
    write: boolean,
  ) {
    await assertGoogleAccess(userId, companyId, this.companyRepository, write);
    return findGoogleConnectionOfCompany(
      companyId,
      connectionId,
      this.repository,
      'gmail',
    );
  }

  async rules(userId: string, companyId: string, connectionId: string) {
    await this.gmailConnection(userId, companyId, connectionId, false);
    return (await this.repository.findRules(connectionId)).map(emailRuleView);
  }

  async createRule(
    userId: string,
    companyId: string,
    connectionId: string,
    dto: CreateEmailRuleDto,
  ) {
    await this.gmailConnection(userId, companyId, connectionId, true);
    const { fields, labelPaths } = emailRuleFields(dto);
    return emailRuleView(
      await this.repository.createRule(connectionId, fields, labelPaths),
    );
  }

  async updateRule(
    userId: string,
    companyId: string,
    connectionId: string,
    ruleId: string,
    dto: UpdateEmailRuleDto,
  ) {
    await this.gmailConnection(userId, companyId, connectionId, true);
    const current = await this.repository.findRule(connectionId, ruleId);
    if (!current) throw new NotFoundException('Regra não encontrada');
    // O que não vem fica como estava (e volta a validar-se tudo junto)
    const merged: CreateEmailRuleDto = {
      ...emailRuleView(current),
      ...dto,
      labelPaths: dto.labelPaths ?? current.labelPaths,
      name: dto.name ?? (current.name || undefined),
    };
    const { fields, labelPaths } = emailRuleFields(merged);
    return emailRuleView(
      await this.repository.updateRule(ruleId, fields, labelPaths),
    );
  }

  async deleteRule(
    userId: string,
    companyId: string,
    connectionId: string,
    ruleId: string,
  ) {
    await this.gmailConnection(userId, companyId, connectionId, true);
    if (!(await this.repository.findRule(connectionId, ruleId)))
      throw new NotFoundException('Regra não encontrada');
    await this.repository.deleteRule(ruleId);
    return { deleted: true };
  }

  async reorderRules(
    userId: string,
    companyId: string,
    connectionId: string,
    ids: string[],
  ) {
    await this.gmailConnection(userId, companyId, connectionId, true);
    await this.repository.reorderRules(connectionId, ids);
    return this.rules(userId, companyId, connectionId);
  }

  async previewRule(
    userId: string,
    companyId: string,
    connectionId: string,
    dto: CreateEmailRuleDto,
  ) {
    const connection = await this.gmailConnection(
      userId,
      companyId,
      connectionId,
      false,
    );
    const { fields } = emailRuleFields(dto);
    const token = await googleAccessToken(
      connection,
      this.repository,
      this.config,
    );
    return previewEmailRule(token, fields);
  }

  async runRules(
    userId: string,
    companyId: string,
    connectionId: string,
    scope: RunScope,
  ) {
    await this.gmailConnection(userId, companyId, connectionId, true);
    return this.runRulesOf(companyId, connectionId, scope);
  }

  // ── Para os workflows (já com o acesso visto pelo motor) ──

  /** Um token válido de uma conta desta empresa e desta app. */
  async accessToken(
    companyId: string,
    connectionId: string,
    kind: GoogleKind,
  ): Promise<string> {
    const connection = await this.repository.findConnection(
      companyId,
      connectionId,
    );
    if (!connection || connection.kind !== kind)
      throw new BadRequestException(
        'A conta Google do passo já não está ligada a esta empresa',
      );
    return googleAccessToken(connection, this.repository, this.config);
  }

  /** Uma volta das regras de uma conta (uma de cada vez por conta). */
  async runRulesOf(
    companyId: string,
    connectionId: string,
    scope: RunScope,
    signal?: AbortSignal,
  ) {
    const previous = this.running.get(connectionId);
    const job = (async () => {
      await previous?.catch(() => undefined);
      const connection = await findGoogleConnectionOfCompany(
        companyId,
        connectionId,
        this.repository,
        'gmail',
      );
      const token = await googleAccessToken(
        connection,
        this.repository,
        this.config,
      );
      const result = await runEmailRules(
        token,
        await this.repository.findRules(connectionId),
        scope,
        connection.email,
        signal,
      );
      await this.repository.updateConnection(connectionId, {
        rulesRunAt: new Date(),
      });
      return result;
    })();
    this.running.set(connectionId, job);
    try {
      return await job;
    } finally {
      if (this.running.get(connectionId) === job)
        this.running.delete(connectionId);
    }
  }

  /** As contas da empresa para a lista dos passos (sem os tokens). */
  async accountsOf(companyId: string) {
    const rows = await this.repository.findConnections(companyId);
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      email: row.email,
      status: row.status,
    }));
  }

  /** Para os gatilhos: a ligação crua (o `findConnectionById`). */
  connectionById(id: string) {
    return this.repository.findConnectionById(id);
  }
}
