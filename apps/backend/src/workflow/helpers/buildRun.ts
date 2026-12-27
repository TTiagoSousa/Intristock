import { Prisma } from 'src/generated/prisma/client/client';
import { NewRun } from '../repositories/workflow-repository';
import { RunTrigger, WorkflowGraph } from '../workflow.types';
import { triggerOf } from './parseGraph';

/**
 * Uma execução nova, em fila: leva a cópia do desenho deste momento e começa no
 * gatilho (`pending`, que se grava a cada passo para continuar depois de um reinício).
 */
export function buildRun(
  workflow: { id: string; companyId: string },
  graph: WorkflowGraph,
  trigger: RunTrigger,
  triggerData: Record<string, unknown>,
  triggeredById: string | null,
  now = new Date(),
): NewRun {
  const start = triggerOf(graph);
  return {
    workflowId: workflow.id,
    companyId: workflow.companyId,
    status: 'queued',
    trigger,
    triggeredById,
    triggerData: triggerData as Prisma.InputJsonObject,
    graph: graph as unknown as Prisma.InputJsonObject,
    pending: start ? [start.id] : [],
    startedAt: now,
  };
}
