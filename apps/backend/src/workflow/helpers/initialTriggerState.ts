import { Prisma } from 'src/generated/prisma/client/client';
import { WorkflowGraph } from '../workflow.types';
import { freshColumnState } from './columnTrigger';
import { freshGmailState, gmailTriggerConfig } from './gmailTrigger';
import { triggerOf } from './parseGraph';

/**
 * O estado de um gatilho que liga agora: começa de agora (nada de para trás) — as issues
 * as entradas na coluna, os emails do Gmail.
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
  const gmail =
    trigger?.type === 'trigger.gmail' ? gmailTriggerConfig(trigger.config) : null;
  if (gmail)
    return freshGmailState(gmail, now) as unknown as Prisma.InputJsonObject;
  return Prisma.DbNull;
}
