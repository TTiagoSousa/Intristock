import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { AppSettingService } from 'src/app-setting/app-setting.service';
import { startScheduledJob } from 'src/common/scheduledJob';
import { NotificationService } from 'src/notification/notification.service';
import { CompanyLeadService } from './company-lead.service';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyLeadRepository } from './repositories/prisma/prisma-company-lead-repository';
import { findLeadRecipients } from './helpers/findLeadRecipients';

// As automações e os avisos de voltar a ligar correm de 5 em 5 minutos, mesmo sem ninguém com o quadro aberto
const EVERY_MS = 5 * 60 * 1000;
const STAGGER_MS = 3 * 60 * 1000;

/**
 * As Leads em fundo: em cada secção com automações ligadas, lê a origem, cria as leads das linhas novas e corre as
 * automações (o mesmo que abrir o quadro); depois avisa quem tem uma lead atribuída quando chega a hora de voltar a
 * ligar (uma vez por hora marcada: `callbackNotifiedAt`), se a empresa está ativa, com o call center ligado, e a
 * pessoa ainda trabalha nas leads dela. Uma secção que falhe não para as outras.
 */
@Injectable()
export class CompanyLeadJobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CompanyLeadJobsService.name);
  private stop?: () => void;

  constructor(
    private readonly repository: PrismaCompanyLeadRepository,
    private readonly leads: CompanyLeadService,
    private readonly notifications: NotificationService,
    private readonly settings: AppSettingService,
    private readonly companyRepository: PrismaCompanyRepository,
  ) {}

  onApplicationBootstrap() {
    this.stop = startScheduledJob({
      name: 'company-lead.background',
      everyMs: EVERY_MS,
      staggerMs: STAGGER_MS,
      store: this.settings,
      run: () => this.run(),
      logger: this.logger,
    });
  }

  onModuleDestroy() {
    this.stop?.();
  }

  async run() {
    await this.runRules();
    await this.notifyCallbacks();
  }

  async runRules() {
    for (const board of await this.repository.findBoardsWithRules()) {
      try {
        await this.leads.syncBoard(board, await this.repository.findStages(board.id));
      } catch (error) {
        this.logger.warn(`Automações da secção ${board.id}: ${(error as Error).message}`);
      }
    }
  }

  async notifyCallbacks(now = new Date()) {
    const due = await this.repository.findDueCallbacks(now);
    if (!due.length) return;
    const keyOf = (lead: (typeof due)[number]) => `${lead.id}:${lead.callbackAt!.toISOString()}`;
    // As avisadas antes de haver o callbackNotifiedAt já têm o aviso: só se marcam (não o repetem)
    const sent = await this.repository.findSentCallbackKeys(due.filter((l) => !l.callbackNotifiedAt).map(keyOf));

    // Quem ainda pode receber, por empresa (e se vê as colunas pessoais, para o título)
    const recipients = new Map<string, Map<string, { canSeePersonal: boolean }>>();
    for (const lead of due) {
      const company = lead.board.company;
      if (!recipients.has(company.id)) recipients.set(company.id, await findLeadRecipients(this.companyRepository, company));
    }

    const pending: { lead: (typeof due)[number]; canSeePersonal: boolean }[] = [];
    for (const lead of due) {
      const access = recipients.get(lead.board.company.id)!.get(lead.assignedToId!);
      // Já avisada, ou de quem já não está na empresa (ou não trabalha nas leads): fica marcada, para não voltar
      if (sent.has(keyOf(lead)) || !access) await this.repository.markCallbackNotified(lead.id, lead.callbackAt!);
      else pending.push({ lead, canSeePersonal: access.canSeePersonal });
    }

    // Os títulos de cada secção, como os vê quem recebe (com ou sem as colunas pessoais)
    const titles = new Map<string, string>();
    const groups = new Map<string, typeof pending>();
    for (const item of pending) {
      const key = `${item.lead.board.id}:${item.canSeePersonal}`;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    for (const [key, items] of groups) {
      const board = items[0].lead.board;
      for (const [rowKey, title] of await this.leads.leadTitles(board, items.map((i) => i.lead.rowKey), items[0].canSeePersonal))
        titles.set(`${key}:${rowKey}`, title);
    }

    for (const { lead, canSeePersonal } of pending) {
      const callbackKey = keyOf(lead);
      const link = `/w/${lead.board.company.slug}/call-center/leads/${lead.board.id}?lead=${encodeURIComponent(lead.rowKey)}`;
      try {
        await this.notifications.send(
          [lead.assignedToId!],
          'lead_callback_due',
          {
            callbackKey,
            leadId: lead.id,
            rowKey: lead.rowKey,
            title: titles.get(`${lead.board.id}:${canSeePersonal}:${lead.rowKey}`) ?? lead.rowKey,
            boardName: lead.board.name,
            note: lead.callbackNote,
            at: lead.callbackAt!.toISOString(),
          },
          link,
        );
        await this.repository.markCallbackNotified(lead.id, lead.callbackAt!);
      } catch (error) {
        // Fica por marcar: tenta-se na volta seguinte
        this.logger.warn(`Aviso de voltar a ligar da lead ${lead.id}: ${(error as Error).message}`);
      }
    }
  }
}
