import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { CompanyWorkflow, Prisma } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { buildRun } from '../helpers/buildRun';
import {
  freshColumnState,
  planColumnRuns,
  readColumnState,
} from '../helpers/columnTrigger';
import { triggerOf } from '../helpers/parseGraph';
import { intervalMs } from '../helpers/schedule/intervalMs';
import { nextScheduleRun } from '../helpers/schedule/nextScheduleRun';
import { planScheduleTick } from '../helpers/schedule/planScheduleTick';
import { graphOf } from '../helpers/workflowView';
import { GoogleService } from 'src/google/google.service';
import {
  getMessageOverview,
  listMessageRefs,
  MessageOverview,
} from 'src/google/clients/gmailClient';
import {
  freshGmailState,
  GMAIL_CHECK_EVERY_MS,
  gmailTriggerConfig,
  gmailTriggerQuery,
  planGmailRuns,
  readGmailState,
} from '../helpers/gmailTrigger';
import { MAX_QUEUED_PER_WORKFLOW, WorkflowNode } from '../workflow.types';

/** De quanto em quanto tempo se veem os gatilhos com horário e os das colunas. */
const CHECK_EVERY_MS = 30_000;
/** A primeira volta depois do arranque, com um bocado ao acaso (nada de rajadas num deploy). */
const FIRST_CHECK_MIN_MS = 60_000;
const FIRST_CHECK_JITTER_MS = 30_000;
/** Quantas entradas numa coluna se leem de cada vez por workflow. */
const COLUMN_BATCH = 100;
/** Quantos emails novos se leem de cada vez por workflow. */
const GMAIL_BATCH = 25;

/**
 * As voltas dos gatilhos que não vêm de fora: «A horas certas» (`trigger.schedule`, dias
 * e horas ou cron, à hora de Lisboa), «De tanto em tanto tempo» (`trigger.interval`) e
 * «Tarefa entra numa coluna» (`trigger.column`). De 30 em 30 s vê os workflows ligados
 * das empresas ativas com o módulo `workflows`. Os de horário guardam a próxima volta em
 * `nextRunAt` (null ao guardar ou ligar: calcula-se sem correr) e disparam uma vez na
 * hora — uma volta atrasada mais de 30 min salta-se —, sempre pelo `advanceSchedule`, que
 * só grava se ninguém mexeu entretanto. Os das colunas leem o registo de atividade das
 * tarefas desde o `triggerState` e disparam pelo `startTriggeredRuns` (o `triggerVersion`
 * guarda). «Email novo no Gmail» (`trigger.gmail`) vê a conta de minuto a minuto, pela
 * pesquisa do passo, depois do `triggerState`. Com `MAX_QUEUED_PER_WORKFLOW` em fila não dispara (o horário passa à seguinte,
 * a coluna espera). Uma volta não começa antes de a anterior acabar.
 */
@Injectable()
export class WorkflowSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkflowSchedulerService.name);
  private firstCheck: NodeJS.Timeout | null = null;
  private timer: NodeJS.Timeout | null = null;
  private checking = false;

  constructor(
    private readonly repository: PrismaWorkflowRepository,
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly google: GoogleService,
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

  async check(now = new Date()) {
    if (this.checking) return;
    this.checking = true;
    try {
      const moduleOn = new Map<string, boolean>();
      for (const workflow of await this.repository.findEnabledWorkflows()) {
        const trigger = triggerOf(graphOf(workflow));
        if (
          !trigger ||
          ![
            'trigger.schedule',
            'trigger.interval',
            'trigger.column',
            'trigger.gmail',
          ].includes(trigger.type)
        )
          continue;
        if (!moduleOn.has(workflow.companyId))
          moduleOn.set(
            workflow.companyId,
            await this.companyRepository.isModuleActive(
              workflow.companyId,
              'workflows',
            ),
          );
        if (!moduleOn.get(workflow.companyId)) continue;
        try {
          if (trigger.type === 'trigger.column')
            await this.checkColumn(workflow, trigger, now);
          else if (trigger.type === 'trigger.gmail')
            await this.checkGmail(workflow, trigger, now);
          else await this.checkSchedule(workflow, trigger, now);
        } catch (error) {
          this.logger.warn(
            `Workflow "${workflow.name}": ${(error as Error).message}`,
          );
        }
      }
    } catch (error) {
      this.logger.warn(`Gatilhos com horário: ${(error as Error).message}`);
    } finally {
      this.checking = false;
    }
  }

  private async checkSchedule(
    workflow: CompanyWorkflow,
    trigger: WorkflowNode,
    now: Date,
  ) {
    const nextAfter = (after: Date) => {
      if (trigger.type === 'trigger.schedule')
        return nextScheduleRun(trigger.config, after);
      const every = intervalMs(trigger.config);
      return every ? new Date(after.getTime() + every) : null;
    };
    const tick = planScheduleTick(workflow.nextRunAt, now, nextAfter);
    if (!tick.fire) {
      if (tick.next?.getTime() !== workflow.nextRunAt?.getTime())
        await this.repository.advanceSchedule(
          workflow.id,
          workflow.triggerVersion,
          workflow.nextRunAt,
          tick.next,
          null,
        );
      if (tick.missed)
        this.logger.warn(
          `Workflow "${workflow.name}": a volta das ${workflow.nextRunAt?.toISOString()} passou (servidor desligado) — fica para a seguinte`,
        );
      return;
    }
    const full =
      (await this.repository.countQueued(workflow.id)) >=
      MAX_QUEUED_PER_WORKFLOW;
    const kind = trigger.type === 'trigger.schedule' ? 'schedule' : 'interval';
    const run = full
      ? null
      : buildRun(
          workflow,
          graphOf(workflow),
          kind,
          {
            trigger: kind,
            scheduledAt: workflow.nextRunAt!.toISOString(),
            externalId: `${kind}:${workflow.nextRunAt!.toISOString()}`,
          },
          null,
        );
    if (full)
      this.logger.warn(
        `Workflow "${workflow.name}": ${MAX_QUEUED_PER_WORKFLOW} execuções em fila — esta volta não corre`,
      );
    await this.repository.advanceSchedule(
      workflow.id,
      workflow.triggerVersion,
      workflow.nextRunAt,
      tick.next,
      run,
    );
  }

  private async checkColumn(
    workflow: CompanyWorkflow,
    trigger: WorkflowNode,
    now: Date,
  ) {
    const { projectId, stateId } = trigger.config;
    if (typeof projectId !== 'string' || typeof stateId !== 'string') return;
    if (
      !(await this.companyRepository.isModuleActive(
        workflow.companyId,
        'projects',
      ))
    )
      return;
    const state = readColumnState(workflow.triggerState, projectId, stateId);
    if (!state) {
      // Ligado agora (ou mudou de coluna): começa daqui, sem as entradas de antes
      await this.repository.startTriggeredRuns(
        workflow.id,
        workflow.triggerVersion,
        [],
        freshColumnState(
          projectId,
          stateId,
          now,
        ) as unknown as Prisma.InputJsonObject,
      );
      return;
    }
    const activities = await this.repository.findColumnActivities(
      projectId,
      new Date(state.cursor),
      COLUMN_BATCH,
    );
    if (!activities.length) return;
    const plan = planColumnRuns(workflow, graphOf(workflow), state, activities);
    if (
      plan.runs.length &&
      (await this.repository.countQueued(workflow.id)) + plan.runs.length >
        MAX_QUEUED_PER_WORKFLOW
    ) {
      this.logger.warn(
        `Workflow "${workflow.name}": a fila está cheia — as tarefas da coluna esperam`,
      );
      return;
    }
    const saved = await this.repository.startTriggeredRuns(
      workflow.id,
      workflow.triggerVersion,
      plan.runs,
      plan.state as unknown as Prisma.InputJsonObject,
    );
    if (saved && plan.runs.length)
      this.logger.log(
        `Workflow "${workflow.name}": ${plan.runs.length} execução(ões) da coluna`,
      );
  }

  private async checkGmail(
    workflow: CompanyWorkflow,
    trigger: WorkflowNode,
    now: Date,
  ) {
    const config = gmailTriggerConfig(trigger.config);
    if (!config) return;
    const state = readGmailState(workflow.triggerState, config);
    if (!state) {
      // Ligado agora (ou mudou de conta ou de pesquisa): começa daqui, sem os emails de antes
      await this.repository.startTriggeredRuns(
        workflow.id,
        workflow.triggerVersion,
        [],
        freshGmailState(config, now) as unknown as Prisma.InputJsonObject,
      );
      return;
    }
    if (now.getTime() - Date.parse(state.checkedAt) < GMAIL_CHECK_EVERY_MS)
      return;
    const connection = await this.google.connectionById(config.connectionId);
    if (
      !connection ||
      connection.companyId !== workflow.companyId ||
      connection.status === 'paused'
    )
      return;
    const token = await this.google.accessToken(
      workflow.companyId,
      config.connectionId,
      'gmail',
    );
    const refs = await listMessageRefs(
      token,
      gmailTriggerQuery(state),
      GMAIL_BATCH,
    );
    const seen = new Set(state.seen);
    const emails: MessageOverview[] = [];
    for (const ref of refs)
      if (!seen.has(ref.id))
        emails.push(await getMessageOverview(token, ref.id));
    const plan = planGmailRuns(
      workflow,
      graphOf(workflow),
      state,
      emails,
      { id: connection.id, email: connection.email },
      now,
    );
    if (
      plan.runs.length &&
      (await this.repository.countQueued(workflow.id)) + plan.runs.length >
        MAX_QUEUED_PER_WORKFLOW
    ) {
      this.logger.warn(
        `Workflow "${workflow.name}": a fila está cheia — os emails novos esperam`,
      );
      return;
    }
    const saved = await this.repository.startTriggeredRuns(
      workflow.id,
      workflow.triggerVersion,
      plan.runs,
      plan.state as unknown as Prisma.InputJsonObject,
    );
    if (saved && plan.runs.length)
      this.logger.log(
        `Workflow "${workflow.name}": ${plan.runs.length} execução(ões) de emails novos`,
      );
  }
}
