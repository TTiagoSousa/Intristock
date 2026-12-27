import { Prisma } from 'src/generated/prisma/client/client';
import { WorkflowGraph } from '../workflow.types';
import { freshTriggerState } from './triggerDedupe';
import { triggerRepositoryOf } from './triggerKey';

/** O estado de um gatilho que liga agora: começa de agora (nada de para trás). */
export function initialTriggerState(
  graph: WorkflowGraph,
  now = new Date(),
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  const repositoryId = triggerRepositoryOf(graph);
  return repositoryId
    ? (freshTriggerState(
        repositoryId,
        now,
      ) as unknown as Prisma.InputJsonObject)
    : Prisma.DbNull;
}
