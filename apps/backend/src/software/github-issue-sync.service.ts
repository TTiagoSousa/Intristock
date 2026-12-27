import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from './repositories/prisma/prisma-github-connection-repository';
import { GithubIssueSyncTarget } from './repositories/github-repository';
import { syncRepositoryIssues } from './helpers/issues/syncRepositoryIssues';

/** De quanto em quanto tempo se vê que repositórios já passaram o `pollMinutes` da ligação. */
const CHECK_EVERY_MS = 60_000;
/** A primeira volta: 2 a 4 minutos depois do arranque (um deploy não faz uma rajada ao GitHub). */
const FIRST_CHECK_MIN_MS = 120_000;
const FIRST_CHECK_JITTER_MS = 120_000;
/** Uma folga para a volta de minuto a minuto não saltar um intervalo por segundos. */
const DUE_SLACK_MS = 5_000;

/**
 * As issues e os PRs dos repositórios ligados a um software (`GithubIssue`), de cada ligação
 * não pausada no intervalo dela (`pollMinutes`), só nas empresas com o módulo `software`. Uma
 * volta não começa antes de a anterior acabar e um repositório nunca se lê duas vezes ao mesmo
 * tempo (o «Atualizar» espera pela leitura que já está a correr). Não é o poller dos workflows:
 * esse pede as novas para os gatilhos; este guarda todas para o ecrã.
 */
@Injectable()
export class GithubIssueSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GithubIssueSyncService.name);
  private firstCheck: NodeJS.Timeout | null = null;
  private timer: NodeJS.Timeout | null = null;
  private checking = false;
  // As leituras a correr, por repositório
  private readonly running = new Map<string, Promise<number>>();

  constructor(
    private readonly repository: PrismaGithubConnectionRepository,
    private readonly companyRepository: PrismaCompanyRepository,
  ) {}

  onModuleInit() {
    const delay =
      FIRST_CHECK_MIN_MS + Math.floor(Math.random() * FIRST_CHECK_JITTER_MS);
    this.firstCheck = setTimeout(() => {
      void this.check();
      this.timer = setInterval(() => void this.check(), CHECK_EVERY_MS);
      this.timer.unref();
    }, delay);
    this.firstCheck.unref();
  }

  onModuleDestroy() {
    if (this.firstCheck) clearTimeout(this.firstCheck);
    if (this.timer) clearInterval(this.timer);
  }

  async check() {
    if (this.checking) return;
    this.checking = true;
    try {
      const now = Date.now();
      const moduleOn = new Map<string, boolean>();
      for (const target of await this.repository.findIssueSyncTargets(null)) {
        const last = target.issuesSyncedAt?.getTime();
        const every =
          Math.max(1, target.connection.pollMinutes) * 60_000 - DUE_SLACK_MS;
        if (last !== undefined && now - last < every) continue;
        if (!moduleOn.has(target.companyId))
          moduleOn.set(
            target.companyId,
            await this.companyRepository.isModuleActive(
              target.companyId,
              'software',
            ),
          );
        if (!moduleOn.get(target.companyId)) continue;
        await this.sync(target).catch((error: Error) =>
          this.logger.warn(`Issues de ${target.fullName}: ${error.message}`),
        );
      }
    } catch (error) {
      this.logger.warn(`Issues do GitHub: ${(error as Error).message}`);
    } finally {
      this.checking = false;
    }
  }

  /** Lê já estes repositórios (o «Atualizar»); um erro de um vai no resultado dele. */
  async syncNow(repositoryIds: string[]) {
    const targets = await this.repository.findIssueSyncTargets({
      repositoryIds,
    });
    return Promise.all(
      targets.map(async (target) => {
        try {
          return { id: target.id, count: await this.sync(target) };
        } catch (error) {
          return { id: target.id, error: (error as Error).message };
        }
      }),
    );
  }

  /** Lê um repositório em fundo, sem esperar (logo depois de o ligar). */
  syncInBackground(repositoryId: string) {
    void this.syncNow([repositoryId]).catch(() => undefined);
  }

  private sync(target: GithubIssueSyncTarget): Promise<number> {
    const running = this.running.get(target.id);
    if (running) return running;
    const promise = syncRepositoryIssues(target, this.repository).finally(() =>
      this.running.delete(target.id),
    );
    this.running.set(target.id, promise);
    return promise;
  }
}
