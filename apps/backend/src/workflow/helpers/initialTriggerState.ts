import { Prisma } from 'src/generated/prisma/client/client';
import { WorkflowGraph } from '../workflow.types';
import { freshColumnState } from './columnTrigger';
import { triggerOf } from './parseGraph';
import { freshTriggerState } from './triggerDedupe';
import { triggerRepositoryOf } from './triggerKey';

/**
 * O estado de um gatilho que liga agora: começa de agora (nada de para trás) — as issues
 * do repositório ou as entradas na coluna.
 */
export function initialTriggerState(
  graph: WorkflowGraph,
  now = new Date(),
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  const trigger = triggerOf(graph);
  const { projectId, stateId } = trigger?.config ?? {};
  if (
    trigger?.type === 'trigger.column' &&
    typeof projectId === 'string' &&
    typeof stateId === 'string'
  )
    return freshColumnState(
      projectId,
      stateId,
      now,
    ) as unknown as Prisma.InputJsonObject;
  const repositoryId = triggerRepositoryOf(graph);
  return repositoryId
    ? (freshTriggerState(
        repositoryId,
        now,
      ) as unknown as Prisma.InputJsonObject)
    : Prisma.DbNull;
}
