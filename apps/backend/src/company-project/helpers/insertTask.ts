import { BadRequestException } from '@nestjs/common';
import { ProjectDetailRow } from '../repositories/company-project-repository';
import { PrismaProjectTaskRepository } from '../repositories/prisma/prisma-project-task-repository';
import { CLOSED_GROUPS, TaskActor } from './projectConstants';
import { fromDay } from './fromDay';
import { readProjectSettings } from './readProjectSettings';
import { ResolvedTaskInput } from './resolveTaskInput';
import { taskView } from './taskView';

export interface TaskOrigin {
  source: TaskActor;
  externalId?: string | null;
  externalUrl?: string | null;
}

/**
 * Cria uma tarefa (o comum às pessoas e às automações): o número do projeto, a coluna
 * pedida ou a de entrada, no fim da coluna (a posição sai na transação da criação), e o
 * "criou" no histórico.
 */
export async function insertTask(
  project: ProjectDetailRow,
  input: ResolvedTaskInput & { title: string },
  actor: TaskActor,
  userId: string | null,
  origin: TaskOrigin,
  taskRepository: PrismaProjectTaskRepository,
) {
  const settings = readProjectSettings(project.settings);
  const state =
    input.state ??
    project.states.find((item) => item.id === settings.defaultStateId) ??
    project.states[0];
  if (!state) throw new BadRequestException('O projeto não tem colunas');

  const task = await taskRepository.createTask(
    project.id,
    {
      title: input.title,
      description: input.description ?? '',
      stateId: state.id,
      priority: input.priority ?? 'none',
      assigneeId: input.assignee?.id ?? null,
      labels: input.labels ?? [],
      startDate: fromDay(input.startDate),
      dueDate: fromDay(input.dueDate),
      parentId: input.parent?.id ?? null,
      cycleId: input.cycle?.id ?? null,
      source: origin.source,
      externalId: origin.externalId ?? null,
      externalUrl: origin.externalUrl ?? null,
      completedAt: CLOSED_GROUPS.includes(state.group) ? new Date() : null,
      createdById: userId,
    },
    (input.modules ?? []).map((item) => item.id),
    { userId, actor, kind: 'created', data: { state: state.name } },
  );
  const row = await taskRepository.findTaskRow(task.id);
  return taskView(row!, project.identifier);
}
