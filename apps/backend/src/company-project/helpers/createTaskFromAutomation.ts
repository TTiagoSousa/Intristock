import { BadRequestException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client/client';
import { insertTask } from './insertTask';
import { loadProjectContext } from './loadProjectContext';
import { AutomationActor } from './projectConstants';
import { ProjectDeps } from './projectDeps';
import { resolveTaskInput } from './resolveTaskInput';
import { taskView } from './taskView';

export interface AutomationTaskInput {
  projectId: string;
  /** A coluna; sem ela, a de entrada do projeto. */
  stateId?: string | null;
  title: string;
  description?: string;
  priority?: string;
  labels?: string[];
  source: AutomationActor;
  /** O id na origem (ex.: `issue:<repo>:<número>`): a mesma não entra duas vezes. */
  externalId?: string | null;
  externalUrl?: string | null;
}

/**
 * Uma tarefa criada por um workflow ou pelo GitHub (sem pessoa). Com `externalId`
 * é idempotente: se o projeto já a tem, devolve essa (`created` falso).
 */
export async function createTaskFromAutomation(
  input: AutomationTaskInput,
  deps: ProjectDeps,
) {
  const project = await loadProjectContext(
    input.projectId,
    null,
    deps.projectRepository,
  );
  if (project.archivedAt)
    throw new BadRequestException('O projeto está arquivado');

  const existingView = async () => {
    if (!input.externalId) return null;
    const existing = await deps.taskRepository.findTaskByExternalId(
      project.id,
      input.externalId,
    );
    if (!existing) return null;
    const row = await deps.taskRepository.findTaskRow(existing.id);
    return { ...taskView(row!, project.identifier), created: false };
  };

  const found = await existingView();
  if (found) return found;

  const fields = await resolveTaskInput(
    {
      title: input.title,
      description: input.description,
      priority: input.priority,
      labels: input.labels,
      ...(input.stateId ? { stateId: input.stateId } : {}),
    },
    project,
    '',
    null,
    deps.taskRepository,
  );
  try {
    const task = await insertTask(
      project,
      { ...fields, title: fields.title! },
      input.source,
      null,
      {
        source: input.source,
        externalId: input.externalId,
        externalUrl: input.externalUrl,
      },
      deps.taskRepository,
    );
    return { ...task, created: true };
  } catch (error) {
    // Dois pedidos ao mesmo tempo com o mesmo `externalId`: o segundo devolve o primeiro
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const again = await existingView();
      if (again) return again;
    }
    throw error;
  }
}
