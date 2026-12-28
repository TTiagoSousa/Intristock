import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaCompanyProjectRepository } from 'src/company-project/repositories/prisma/prisma-company-project-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { NodeDeps } from '../nodes/nodeTypes';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { QueuedWorkflow } from '../repositories/workflow-repository';
import { queueSlots } from '../helpers/queueSlots';
import { afterRunFinished } from '../helpers/afterRunFinished';
import { executeRun } from './executeRun';
import { WorkflowNodeDepsService } from './workflow-node-deps.service';
import { createRunGate, RunGate } from './runGate';

/** De quanto em quanto tempo se vê a fila. */
const TICK_MS = 5000;
/** A primeira volta depois do arranque (as outras tarefas têm outros tempos). */
const FIRST_TICK_MS = 15_000;
/** No máximo tantas em fila passam a correr numa volta (todos os workflows juntos). */
const QUEUED_PER_TICK = 200;
/** No máximo tantas execuções a correr neste processo ao mesmo tempo (as outras esperam). */
const MAX_ACTIVE_RUNS = 10;

/**
 * A fila das execuções, na base: de 5 em 5 s dá a vez às que estão em fila (cada
 * workflow só pede as vagas que tem até ao seu `maxParallel`, `queueSlots`, por isso um
 * workflow cheio não tapa os outros) e põe a correr as que estão `running` e ninguém
 * está a tratar — também as que ficaram a meio num reinício, que continuam pelo
 * `pending`. Antes disso acorda as `waiting` que já podem seguir (a hora de uma espera
 * ou de uma nova tentativa, as execuções de dentro acabadas). As em fila de uma empresa
 * desativada ou sem o módulo `workflows` cancelam-se. Depois de cada uma acabar correm os
 * gatilhos de erro e o recomeço (`afterRunFinished`). Uma volta não começa antes de a
 * anterior acabar.
 */
@Injectable()
export class WorkflowRunnerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkflowRunnerService.name);
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;
  private readonly active = new Set<string>();
  private readonly nodeDeps: NodeDeps;
  private readonly gate: RunGate;

  constructor(
    private readonly repository: PrismaWorkflowRepository,
    nodeDeps: WorkflowNodeDepsService,
    companyRepository: PrismaCompanyRepository,
    projectRepository: PrismaCompanyProjectRepository,
  ) {
    this.nodeDeps = nodeDeps.deps;
    this.gate = createRunGate(companyRepository, projectRepository, repository);
  }

  onModuleInit() {
    this.timer = setTimeout(() => {
      void this.tick();
      this.timer = setInterval(() => void this.tick(), TICK_MS);
      this.timer.unref();
    }, FIRST_TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
  }

  async tick() {
    if (this.ticking) return;
    this.ticking = true;
    try {
      await this.wakeWaiting();
      await this.promoteQueued();
      await this.runRunning();
    } catch (error) {
      this.logger.warn(`Workflows: ${(error as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }

  private async promoteQueued() {
    const workflows = await this.repository.findQueuedWorkflows();
    if (!workflows.length) return;
    // A empresa ativa e o módulo ligado (uma vez por empresa); senão cancelam-se
    const blocks = new Map<string, string | null>();
    const open: QueuedWorkflow[] = [];
    for (const workflow of workflows) {
      if (!blocks.has(workflow.companyId))
        blocks.set(
          workflow.companyId,
          await this.gate.companyBlock(workflow.companyId),
        );
      const blocked = blocks.get(workflow.companyId);
      if (blocked) {
        const count = await this.repository.cancelQueuedRuns(
          workflow.workflowId,
          blocked,
        );
        if (count)
          this.logger.warn(
            `Workflow ${workflow.workflowId}: ${count} em fila canceladas — ${blocked}`,
          );
      } else open.push(workflow);
    }
    if (!open.length) return;
    const running = await this.repository.countRunning(
      open.map((workflow) => workflow.workflowId),
    );
    for (const slot of queueSlots(open, running, QUEUED_PER_TICK))
      for (const id of await this.repository.findQueuedRunIds(
        slot.workflowId,
        slot.take,
      ))
        await this.repository.updateRunIf(id, ['queued'], {
          status: 'running',
          startedAt: new Date(),
        });
  }

  /**
   * Acorda as que estão `waiting`: as que esperam por uma hora que chegou (um «Esperar»,
   * uma nova tentativa) e as que esperam por execuções de dentro que já acabaram todas.
   * Voltam a `running` e continuam pelo `pending`.
   */
  private async wakeWaiting() {
    const due = await this.repository.findDueWaitingRunIds(new Date());
    for (const id of await this.repository.findChildWaitingRunIds())
      if (!due.includes(id) && !(await this.repository.countActiveChildren(id)))
        due.push(id);
    for (const id of due)
      await this.repository.updateRunIf(id, ['waiting'], {
        status: 'running',
        waitUntil: null,
      });
  }

  private async runRunning() {
    for (const id of await this.repository.findRunningIds()) {
      if (this.active.has(id)) continue;
      if (this.active.size >= MAX_ACTIVE_RUNS) break;
      this.active.add(id);
      void executeRun(id, this.repository, this.nodeDeps, {
        logger: this.logger,
        gate: this.gate,
        afterFinish: (finished) => afterRunFinished(finished, this.repository),
      })
        .catch(async (error: Error) => {
          this.logger.warn(`Execução ${id}: ${error.message}`);
          await this.repository
            .updateRunIf(id, ['running'], {
              status: 'failed',
              error: error.message.slice(0, 4000),
              finishedAt: new Date(),
            })
            .catch(() => undefined);
        })
        .finally(() => this.active.delete(id));
    }
  }
}
