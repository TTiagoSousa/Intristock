import { Prisma } from 'src/generated/prisma/client/client';
import { ProjectDetailRow } from '../repositories/company-project-repository';
import {
  ActivityEntry,
  TaskWithState,
} from '../repositories/project-task-repository';
import { PrismaProjectTaskRepository } from '../repositories/prisma/prisma-project-task-repository';
import { completedAtFor } from './completedAtFor';
import { fromDay } from './fromDay';
import { placeInColumn } from './placeInColumn';
import { TaskActor } from './projectConstants';
import { ResolvedTaskInput } from './resolveTaskInput';
import { taskKey } from './taskKey';
import { taskView } from './taskView';
import { toDay } from './toDay';

export interface TaskPlacement {
  beforeId?: string | null;
  afterId?: string | null;
  position?: number;
}

/**
 * Aplica as mudanças a uma tarefa (o comum às pessoas e às automações) e escreve cada
 * uma no histórico (`kind` + `data`; o texto faz-se no ecrã). Mudar de coluna acerta
 * o `completedAt`; com `beforeId`/`afterId` fica nesse sítio da coluna de destino.
 */
export async function applyTaskChanges(
  current: TaskWithState,
  project: ProjectDetailRow,
  input: ResolvedTaskInput,
  placement: TaskPlacement,
  actor: TaskActor,
  userId: string | null,
  taskRepository: PrismaProjectTaskRepository,
) {
  const data: Prisma.ProjectTaskUncheckedUpdateInput = {};
  const activity: ActivityEntry[] = [];
  const log = (kind: string, payload: Prisma.InputJsonValue = {}) =>
    activity.push({ userId, actor, kind, data: payload });

  if (input.title !== undefined && input.title !== current.title) {
    data.title = input.title;
    log('title', { from: current.title, to: input.title });
  }
  if (
    input.description !== undefined &&
    input.description !== current.description
  ) {
    data.description = input.description;
    log('description');
  }
  if (input.state && input.state.id !== current.stateId) {
    data.stateId = input.state.id;
    data.completedAt = completedAtFor(
      current.state.group,
      input.state.group,
      current.completedAt,
    );
    log('state', {
      from: current.state.name,
      to: input.state.name,
      toGroup: input.state.group,
    });
  }
  if (input.priority !== undefined && input.priority !== current.priority) {
    data.priority = input.priority;
    log('priority', { from: current.priority, to: input.priority });
  }
  if (
    input.assignee !== undefined &&
    (input.assignee?.id ?? null) !== current.assigneeId
  ) {
    data.assigneeId = input.assignee?.id ?? null;
    log('assignee', {
      from: current.assignee?.fullName ?? null,
      to: input.assignee?.fullName ?? null,
    });
  }
  if (
    input.labels !== undefined &&
    input.labels.join('|') !== current.labels.join('|')
  ) {
    data.labels = input.labels;
    const before = new Set(current.labels);
    const after = new Set(input.labels);
    log('labels', {
      added: input.labels.filter((label) => !before.has(label)),
      removed: current.labels.filter((label) => !after.has(label)),
    });
  }
  if (
    input.startDate !== undefined &&
    input.startDate !== toDay(current.startDate)
  ) {
    data.startDate = fromDay(input.startDate);
    log('start_date', { from: toDay(current.startDate), to: input.startDate });
  }
  if (input.dueDate !== undefined && input.dueDate !== toDay(current.dueDate)) {
    data.dueDate = fromDay(input.dueDate);
    log('due_date', { from: toDay(current.dueDate), to: input.dueDate });
  }
  if (
    input.parent !== undefined &&
    (input.parent?.id ?? null) !== current.parentId
  ) {
    data.parentId = input.parent?.id ?? null;
    log('parent', {
      to: input.parent
        ? taskKey(project.identifier, input.parent.number)
        : null,
    });
  }
  if (
    input.cycle !== undefined &&
    (input.cycle?.id ?? null) !== current.cycleId
  ) {
    data.cycleId = input.cycle?.id ?? null;
    log('cycle', {
      from: current.cycle?.name ?? null,
      to: input.cycle?.name ?? null,
    });
  }

  let moduleIds: string[] | null = null;
  if (input.modules !== undefined) {
    const before = current.modules.map((item) => item.module);
    const beforeIds = new Set(before.map((item) => item.id));
    const afterIds = new Set(input.modules.map((item) => item.id));
    const added = input.modules
      .filter((item) => !beforeIds.has(item.id))
      .map((item) => item.name);
    const removed = before
      .filter((item) => !afterIds.has(item.id))
      .map((item) => item.name);
    if (added.length || removed.length) {
      moduleIds = [...afterIds];
      log('modules', { added, removed });
    }
  }

  if (placement.position !== undefined) data.position = placement.position;
  if (placement.beforeId !== undefined || placement.afterId !== undefined) {
    const position = await placeInColumn(
      input.state?.id ?? current.stateId,
      current.id,
      { beforeId: placement.beforeId, afterId: placement.afterId },
      taskRepository,
    );
    if (position !== null) data.position = position;
    else delete data.position;
  } else if (data.stateId && placement.position === undefined) {
    // Noutra coluna sem sítio escolhido: vai para o fim
    data.position = (await taskRepository.maxPosition(input.state!.id)) + 1;
  }

  if (Object.keys(data).length || moduleIds || activity.length) {
    await taskRepository.updateTask(current.id, data, moduleIds, activity);
  }
  const row = await taskRepository.findTaskRow(current.id);
  return taskView(row!, project.identifier);
}
