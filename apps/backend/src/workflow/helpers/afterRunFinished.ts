import { Prisma } from 'src/generated/prisma/client/client';
import type { FinishedRun } from '../engine/executeRun';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { MAX_QUEUED_PER_WORKFLOW } from '../workflow.types';
import { buildRun } from './buildRun';
import { triggerOf } from './parseGraph';
import { readSettings } from './readSettings';
import { graphOf } from './workflowView';

/**
 * O que vem depois de uma execução acabar. Falhou (e não é de dentro de outra, nem
 * de um gatilho de erro): corre cada workflow ligado da empresa com o gatilho «Quando
 * outro falha» que vigia este (ou todos), nunca o próprio, com o workflow, a execução, o
 * erro e o passo. Um «Finalizar» com `restart`: corre o workflow outra vez com os mesmos
 * dados, se estiver ligado, sem nenhuma em fila e abaixo do `maxRestarts` seguidos.
 */
export async function afterRunFinished(
  finished: FinishedRun,
  repository: PrismaWorkflowRepository,
): Promise<void> {
  const run = await repository.findRun(finished.runId);
  if (!run) return;
  const workflow = await repository.findWorkflow(run.workflowId);
  if (!workflow) return;
  const triggerData = (run.triggerData ?? {}) as Record<string, unknown>;

  if (finished.restart) {
    const restarts = Number(triggerData.restartCount) || 0;
    const settings = readSettings(workflow.settings);
    if (
      workflow.enabled &&
      restarts < settings.maxRestarts &&
      (await repository.countQueued(workflow.id)) === 0
    )
      await repository.createRun(
        buildRun(
          workflow,
          graphOf(workflow),
          'restart',
          {
            ...triggerData,
            originRunId: undefined,
            restartCount: restarts + 1,
            restartedFrom: run.id,
          },
          run.triggeredById,
        ),
      );
  }

  if (
    finished.status !== 'failed' ||
    run.trigger === 'error' ||
    run.parentRunId ||
    run.trigger === 'for_each'
  )
    return;
  for (const target of await repository.findEnabledCompanyWorkflows(
    run.companyId,
  )) {
    if (target.id === workflow.id) continue;
    const graph = graphOf(target);
    const trigger = triggerOf(graph);
    if (trigger?.type !== 'trigger.error') continue;
    const watched = trigger.config.workflowId;
    if (typeof watched === 'string' && watched && watched !== workflow.id)
      continue;
    if ((await repository.countQueued(target.id)) >= MAX_QUEUED_PER_WORKFLOW)
      continue;
    await repository.createRun(
      buildRun(
        target,
        graph,
        'error',
        {
          trigger: 'error',
          workflow: { id: workflow.id, name: workflow.name },
          failedRun: {
            id: run.id,
            trigger: run.trigger,
            startedAt: run.startedAt.toISOString(),
          },
          error: finished.error,
          node: finished.failedNode,
          externalId: `error:${run.id}`,
        } as Prisma.InputJsonObject,
        null,
      ),
    );
  }
}
