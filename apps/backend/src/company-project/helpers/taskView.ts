import { TaskListRow } from '../repositories/project-task-repository';
import { taskKey } from './taskKey';
import { toDay } from './toDay';

/** Uma tarefa como vai para o quadro e para a lista (sem a descrição, que só vai no detalhe). */
export function taskView(row: TaskListRow, identifier: string) {
  return {
    id: row.id,
    projectId: row.projectId,
    key: taskKey(identifier, row.number),
    number: row.number,
    title: row.title,
    state: row.state,
    priority: row.priority,
    assignee: row.assignee,
    labels: row.labels,
    startDate: toDay(row.startDate),
    dueDate: toDay(row.dueDate),
    parentId: row.parentId,
    cycleId: row.cycleId,
    position: row.position,
    modules: row.modules.map((item) => item.module),
    source: row.source,
    externalId: row.externalId,
    externalUrl: row.externalUrl,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    counts: row._count,
  };
}

export type TaskView = ReturnType<typeof taskView>;
