import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { CompanyWorkflow, Prisma } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { GithubService } from 'src/software/github.service';
import { WatchedGithubRepository } from 'src/software/repositories/github-repository';
import { nodeDefinition } from '../nodes/nodeRegistry';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { triggerOf } from '../helpers/parseGraph';
import { PolledItem, planTriggeredRuns } from '../helpers/planTriggeredRuns';
import { askSince, readTriggerState } from '../helpers/triggerDedupe';
import { graphOf } from '../helpers/workflowView';
import { MAX_QUEUED_PER_WORKFLOW } from '../workflow.types';

/** De quanto em quanto tempo se vê se há repositórios por ver (cada um tem o seu `pollMinutes`). */
const CHECK_EVERY_MS = 60_000;
/** A primeira volta depois do arranque, com um bocado ao acaso. */
const FIRST_CHECK_MIN_MS = 90_000;
const FIRST_CHECK_JITTER_MS = 60_000;
/** Quantos repositórios se veem ao mesmo tempo. */
const POLL_CONCURRENCY = 3;

type Kind = 'issue' | 'pr';

interface Watcher {
  workflow: CompanyWorkflow;
  kind: Kind;
}

const cursorsOf = (raw: unknown) =>
  (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<
    string,
    unknown
  >;

/**
 * As voltas dos gatilhos do GitHub. De minuto a minuto vê os workflows ligados das
 * empresas ativas (com o módulo `workflows`) cujo gatilho é «Issue nova» ou «PR novo»,
 * junta-os por repositório e, quando passou o `pollMinutes` da ligação desde a última
 * volta (`cursors.workflowsPolledAt`), pede ao GitHub o que é novo (uma vez por
 * repositório) e cria uma execução por item que cada workflow ainda não viu, na mesma
 * transação que o estado (`triggerState`, guardado pelo `triggerVersion`). Um workflow com
 * `MAX_QUEUED_PER_WORKFLOW` em fila não dispara: fica o aviso `queue_full` no
 * `triggerState` e o estado não avança (os itens disparam numa volta seguinte). Uma volta
 * não começa antes de a anterior acabar; no máximo 3 repositórios ao mesmo tempo.
 */
@Injectable()
export class WorkflowPollerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkflowPollerService.name);
  private firstCheck: NodeJS.Timeout | null = null;
  private timer: NodeJS.Timeout | null = null;
  private polling = false;

  constructor(
    private readonly repository: PrismaWorkflowRepository,
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly github: GithubService,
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
    if (this.polling) return;
    this.polling = true;
    try {
      const watchers = await this.watchersByRepository();
      if (!watchers.size) return;
      const now = Date.now();
      const due = (await this.github.listWatchedRepositories()).filter(
        (repository) => {
          if (!watchers.has(repository.id)) return false;
          const polled = cursorsOf(repository.cursors).workflowsPolledAt;
          const last = typeof polled === 'string' ? Date.parse(polled) : NaN;
          return (
            Number.isNaN(last) ||
            now - last >= Math.max(1, repository.pollMinutes) * 60_000 - 5_000
          );
        },
      );
      for (let index = 0; index < due.length; index += POLL_CONCURRENCY)
        await Promise.all(
          due
            .slice(index, index + POLL_CONCURRENCY)
            .map((repository) =>
              this.pollRepository(repository, watchers.get(repository.id)!),
            ),
        );
    } catch (error) {
      this.logger.warn(`Gatilhos do GitHub: ${(error as Error).message}`);
    } finally {
      this.polling = false;
    }
  }

  /** Os workflows ligados com gatilho do GitHub, por repositório (só com o módulo ligado). */
  private async watchersByRepository() {
    const byRepository = new Map<string, Watcher[]>();
    const moduleOn = new Map<string, boolean>();
    for (const workflow of await this.repository.findEnabledWorkflows()) {
      const trigger = triggerOf(graphOf(workflow));
      const kind = trigger ? nodeDefinition(trigger.type)?.trigger : undefined;
      if (kind !== 'github_issue' && kind !== 'github_pr') continue;
      const repositoryId = trigger!.config.repositoryId;
      if (typeof repositoryId !== 'string' || !repositoryId) continue;
      if (!moduleOn.has(workflow.companyId))
        moduleOn.set(
          workflow.companyId,
          await this.companyRepository.isModuleActive(
            workflow.companyId,
            'workflows',
          ),
        );
      if (!moduleOn.get(workflow.companyId)) continue;
      const list = byRepository.get(repositoryId) ?? [];
      list.push({ workflow, kind: kind === 'github_issue' ? 'issue' : 'pr' });
      byRepository.set(repositoryId, list);
    }
    return byRepository;
  }

  private async pollRepository(
    repository: WatchedGithubRepository,
    watchers: Watcher[],
  ) {
    // Um repositório só serve os workflows da empresa dele
    const own = watchers.filter(
      (watcher) => watcher.workflow.companyId === repository.companyId,
    );
    const polledAt = new Date();
    const latest: Partial<Record<Kind, string>> = {};
    try {
      // O id do GitHub (o `externalId` das execuções não muda com o nome do repositório)
      const githubId = await this.repository.findRepositoryGithubId(
        repository.id,
      );
      if (githubId === null) return;
      for (const kind of ['issue', 'pr'] as Kind[]) {
        const list = own.filter((watcher) => watcher.kind === kind);
        if (!list.length) continue;
        // Desde o mais atrasado dos workflows (cada um filtra o que já viu)
        const since = new Date(
          Math.min(
            ...list.map((watcher) => {
              const state = readTriggerState(
                watcher.workflow.triggerState,
                repository.id,
              );
              return state ? askSince(state).getTime() : polledAt.getTime();
            }),
          ),
        );
        const items: PolledItem[] =
          kind === 'issue'
            ? await this.github.listNewIssues(repository.id, since)
            : await this.github.listNewPullRequests(repository.id, since);
        if (items.length)
          latest[kind] = items[items.length - 1].createdAt.toISOString();
        for (const watcher of list)
          await this.fire(watcher, { ...repository, githubId }, items);
      }
    } catch (error) {
      this.logger.warn(
        `GitHub ${repository.fullName}: ${(error as Error).message}`,
      );
    }
    const cursors = cursorsOf(repository.cursors);
    await this.github
      .saveCursors(repository.id, {
        ...(cursors as Prisma.InputJsonObject),
        workflowsPolledAt: polledAt.toISOString(),
        ...(latest.issue ? { issuesSince: latest.issue } : {}),
        ...(latest.pr ? { pullsSince: latest.pr } : {}),
      })
      .catch((error: Error) =>
        this.logger.warn(
          `GitHub ${repository.fullName} por marcar: ${error.message}`,
        ),
      );
  }

  private async fire(
    { workflow, kind }: Watcher,
    repository: WatchedGithubRepository & { githubId: number },
    items: PolledItem[],
  ) {
    const plan = planTriggeredRuns(
      workflow,
      graphOf(workflow),
      kind,
      repository,
      items,
    );
    if (!plan.changed) return;
    if (plan.runs.length) {
      const queued = await this.repository.countQueued(workflow.id);
      if (queued >= MAX_QUEUED_PER_WORKFLOW) {
        this.logger.warn(
          `Workflow "${workflow.name}": ${queued} execuções em fila — o gatilho espera`,
        );
        const current = cursorsOf(workflow.triggerState);
        if (!current.warning)
          await this.repository.startTriggeredRuns(
            workflow.id,
            workflow.triggerVersion,
            [],
            {
              ...(current as Prisma.InputJsonObject),
              warning: {
                kind: 'queue_full',
                limit: MAX_QUEUED_PER_WORKFLOW,
                at: new Date().toISOString(),
              },
            },
          );
        return;
      }
    }
    const saved = await this.repository.startTriggeredRuns(
      workflow.id,
      workflow.triggerVersion,
      plan.runs,
      plan.state as unknown as Prisma.InputJsonObject,
    );
    if (saved && plan.runs.length)
      this.logger.log(
        `Workflow "${workflow.name}": ${plan.runs.length} execução(ões) do GitHub`,
      );
  }
}
