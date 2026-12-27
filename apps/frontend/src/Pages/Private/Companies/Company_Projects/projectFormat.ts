import type { Project_State, Project_Task, Task_Filters } from '../../../../Hooks/Projects/projectTypes';
import { CLOSED_GROUPS } from '../../../../Hooks/Projects/projectTypes';

/** As colunas seguidas com a mesma divisão (`phase`), juntas; sem nenhuma divisão, `undefined`. */
export interface State_Phase {
  key: string;
  name: string | null;
  states: Project_State[];
}

export const statePhases = (states: Project_State[]): State_Phase[] | undefined => {
  if (!states.some((state) => state.phase)) return undefined;
  const phases: State_Phase[] = [];
  for (const state of states) {
    const last = phases[phases.length - 1];
    if (last && last.name === (state.phase ?? null)) last.states.push(state);
    else phases.push({ key: `${phases.length}-${state.id}`, name: state.phase ?? null, states: [state] });
  }
  return phases;
};

/** As tarefas de uma coluna, pela posição (e o número, as mais recentes primeiro). */
export const columnTasks = (tasks: Project_Task[], stateId: string) =>
  tasks.filter((task) => task.state.id === stateId).sort((a, b) => a.position - b.position || b.number - a.number);

export interface Drop_Placement {
  position: number;
  beforeId: string | null;
  afterId: string | null;
}

/**
 * Onde fica uma tarefa largada numa coluna, antes de `beforeId` (null = no fim). Devolve
 * null quando fica no mesmo sítio (não se chama a API).
 */
export const dropPlacement = (
  column: Project_Task[],
  moving: Project_Task,
  beforeId: string | null,
): Drop_Placement | null => {
  const own = column.findIndex((task) => task.id === moving.id);
  if (own >= 0 && (beforeId === moving.id || beforeId === (column[own + 1]?.id ?? null))) return null;
  const items = column.filter((task) => task.id !== moving.id);
  const index = beforeId ? items.findIndex((task) => task.id === beforeId) : -1;
  const next = index >= 0 ? items[index] : null;
  const previous = index >= 0 ? items[index - 1] : items[items.length - 1];
  const position = next
    ? previous
      ? (previous.position + next.position) / 2
      : next.position - 1
    : previous
      ? previous.position + 1
      : 1;
  return { position, beforeId: next?.id ?? null, afterId: next ? null : (previous?.id ?? null) };
};

/** "Ana Maria Silva" → "AS". */
export const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
};

/** O prazo passou e a tarefa ainda está aberta. `today` em YYYY-MM-DD. */
export const isOverdue = (task: Pick<Project_Task, 'dueDate' | 'state'>, today: string) =>
  !!task.dueDate && task.dueDate.slice(0, 10) < today && !CLOSED_GROUPS.includes(task.state.group);

// Cada filtro e o parâmetro do URL em que fica
export const FILTER_PARAMS: Record<keyof Task_Filters, string> = {
  search: 'q',
  stateId: 'state',
  assigneeId: 'assignee',
  priority: 'priority',
  label: 'label',
  moduleId: 'module',
  cycleId: 'cycle',
};
