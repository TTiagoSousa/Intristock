import { Prisma } from 'src/generated/prisma/client/client';
import { NewRun } from '../repositories/workflow-repository';
import { WorkflowGraph } from '../workflow.types';
import { buildRun } from './buildRun';

/** O que o gatilho «Tarefa entra numa coluna» guarda no `triggerState`. */
export interface ColumnTriggerState {
  projectId: string;
  stateId: string;
  /** Daqui para a frente (ISO): a hora de ligar ou a da última entrada vista. */
  cursor: string;
  /** As atividades já vistas com a hora do `cursor` (não disparam outra vez). */
  seen: string[];
}

export interface ColumnActivity {
  id: string;
  createdAt: Date;
  task: {
    id: string;
    number: number;
    title: string;
    description: string;
    priority: string;
    labels: string[];
    stateId: string;
    externalId: string | null;
    externalUrl: string | null;
    project: { id: string; name: string; identifier: string };
    state: { id: string; name: string };
  };
}

/** O estado de um gatilho de coluna a começar agora (as entradas de antes não contam). */
export const freshColumnState = (
  projectId: string,
  stateId: string,
  now: Date,
): ColumnTriggerState => ({
  projectId,
  stateId,
  cursor: now.toISOString(),
  seen: [],
});

/** O estado guardado, se for desta coluna (senão o gatilho recomeça agora). */
export function readColumnState(
  raw: unknown,
  projectId: string,
  stateId: string,
): ColumnTriggerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const state = raw as Partial<ColumnTriggerState>;
  if (state.projectId !== projectId || state.stateId !== stateId) return null;
  if (
    typeof state.cursor !== 'string' ||
    Number.isNaN(Date.parse(state.cursor))
  )
    return null;
  return {
    projectId,
    stateId,
    cursor: state.cursor,
    seen: Array.isArray(state.seen)
      ? state.seen.filter((id): id is string => typeof id === 'string')
      : [],
  };
}

/**
 * As execuções de um gatilho de coluna para as atividades novas (criadas na coluna ou
 * movidas para lá, ordenadas pela hora): uma por atividade ainda não vista cuja tarefa
 * está agora na coluna, com a tarefa em `task`/`item` e o `externalId` `task:<id>`; e o
 * estado seguinte (o `cursor` na última vista, com as dessa hora em `seen`).
 */
export function planColumnRuns(
  workflow: { id: string; companyId: string },
  graph: WorkflowGraph,
  state: ColumnTriggerState,
  activities: ColumnActivity[],
): { runs: NewRun[]; state: ColumnTriggerState } {
  const seen = new Set(state.seen);
  const runs: NewRun[] = [];
  let cursor = state.cursor;
  let atCursor = new Set(state.seen);
  for (const activity of activities) {
    const at = activity.createdAt.toISOString();
    if (at !== cursor) {
      cursor = at;
      atCursor = new Set();
    }
    atCursor.add(activity.id);
    if (seen.has(activity.id)) continue;
    if (activity.task.stateId !== state.stateId) continue;
    const { task } = activity;
    const view = {
      id: task.id,
      key: `${task.project.identifier}-${task.number}`,
      number: task.number,
      title: task.title,
      description: task.description,
      priority: task.priority,
      labels: task.labels,
      stateId: task.stateId,
      externalId: task.externalId,
      externalUrl: task.externalUrl,
    };
    runs.push(
      buildRun(
        workflow,
        graph,
        'column',
        {
          trigger: 'column',
          task: view,
          item: view,
          project: { id: task.project.id, name: task.project.name },
          state: task.state,
          externalId: `task:${task.id}`,
          activityId: activity.id,
        } as Prisma.InputJsonObject,
        null,
      ),
    );
  }
  return {
    runs,
    state: { ...state, cursor, seen: [...atCursor].slice(-200) },
  };
}
