import { BadRequestException } from '@nestjs/common';
import { ProjectState } from 'src/generated/prisma/client/client';
import {
  ProjectDetailRow,
  ProjectUser,
} from '../repositories/company-project-repository';
import { PrismaProjectTaskRepository } from '../repositories/prisma/prisma-project-task-repository';
import { cleanLabels } from './cleanLabels';
import { DESCRIPTION_MAX, TITLE_MAX } from './projectConstants';

export interface TaskInput {
  title?: string;
  description?: string;
  stateId?: string;
  priority?: string;
  assigneeId?: string | null;
  labels?: string[];
  startDate?: string | null;
  dueDate?: string | null;
  parentId?: string | null;
  cycleId?: string | null;
  moduleIds?: string[];
}

/** O que se pediu, já visto contra o projeto (só as chaves que vieram). */
export interface ResolvedTaskInput {
  title?: string;
  description?: string;
  state?: ProjectState;
  priority?: string;
  assignee?: ProjectUser | null;
  labels?: string[];
  startDate?: string | null;
  dueDate?: string | null;
  parent?: { id: string; number: number } | null;
  cycle?: { id: string; name: string } | null;
  modules?: { id: string; name: string }[];
}

/**
 * Valida os campos de uma tarefa contra o projeto: a coluna, o responsável (um membro
 * do projeto ou o dono da empresa), a tarefa-mãe (do projeto, sem dar a volta), o ciclo
 * e os módulos. `taskId` é a tarefa que se muda (nula ao criar).
 */
export async function resolveTaskInput(
  input: TaskInput,
  project: ProjectDetailRow,
  ownerId: string,
  taskId: string | null,
  taskRepository: PrismaProjectTaskRepository,
): Promise<ResolvedTaskInput> {
  const out: ResolvedTaskInput = {};

  if (input.title !== undefined) {
    const title = input.title.trim().slice(0, TITLE_MAX);
    if (!title) throw new BadRequestException('Dá um título à tarefa');
    out.title = title;
  }
  if (input.description !== undefined)
    out.description = input.description.slice(0, DESCRIPTION_MAX);
  if (input.priority !== undefined) out.priority = input.priority;
  if (input.labels !== undefined) out.labels = cleanLabels(input.labels);
  if (input.startDate !== undefined) out.startDate = input.startDate || null;
  if (input.dueDate !== undefined) out.dueDate = input.dueDate || null;

  if (input.stateId !== undefined) {
    const state = project.states.find((item) => item.id === input.stateId);
    if (!state)
      throw new BadRequestException('Essa coluna não é deste projeto');
    out.state = state;
  }

  if (input.assigneeId !== undefined) {
    if (!input.assigneeId) out.assignee = null;
    else {
      const member = project.members.find(
        (item) => item.userId === input.assigneeId,
      );
      if (member) out.assignee = member.user;
      else if (input.assigneeId === ownerId) {
        const [owner] = await taskRepository.findUsers([ownerId]);
        out.assignee = owner ?? null;
      } else
        throw new BadRequestException('O responsável tem de estar no projeto');
    }
  }

  if (input.cycleId !== undefined) {
    if (!input.cycleId) out.cycle = null;
    else {
      const cycle = project.cycles.find((item) => item.id === input.cycleId);
      if (!cycle)
        throw new BadRequestException('Esse ciclo não é deste projeto');
      out.cycle = { id: cycle.id, name: cycle.name };
    }
  }

  if (input.moduleIds !== undefined) {
    const ids = [...new Set(input.moduleIds)];
    const modules = project.modules.filter((item) => ids.includes(item.id));
    if (modules.length !== ids.length)
      throw new BadRequestException('Há módulos que não são deste projeto');
    out.modules = modules.map((item) => ({ id: item.id, name: item.name }));
  }

  if (input.parentId !== undefined) {
    if (!input.parentId) out.parent = null;
    else {
      if (input.parentId === taskId)
        throw new BadRequestException(
          'Uma tarefa não é sub-tarefa dela própria',
        );
      const parent = await taskRepository.findTask(input.parentId);
      if (!parent || parent.projectId !== project.id) {
        throw new BadRequestException(
          'A tarefa-mãe tem de ser do mesmo projeto',
        );
      }
      // Sem voltas: a mãe não pode estar debaixo desta tarefa
      let up = parent.parentId;
      for (let depth = 0; up && depth < 100; depth++) {
        if (up === taskId)
          throw new BadRequestException('Essa tarefa já está debaixo desta');
        up = (await taskRepository.findTask(up))?.parentId ?? null;
      }
      out.parent = { id: parent.id, number: parent.number };
    }
  }

  return out;
}
