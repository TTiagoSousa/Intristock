import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Company, ProjectTask } from 'src/generated/prisma/client/client';
import { ProjectDeps } from './projectDeps';
import { resolveProjectRole } from './projectRoles';
import { managesAllProjects } from './managesAllProjects';
import { parseTaskKey, taskKey } from './taskKey';

/**
 * A outra tarefa de uma relação, pela chave ("APP-12") ou pelo id: de um projeto da
 * mesma empresa que quem pede também vê.
 */
export async function findRelatedTask(
  userId: string,
  company: Company,
  ref: { key?: string; taskId?: string },
  deps: ProjectDeps,
): Promise<{ task: ProjectTask; key: string }> {
  let task: ProjectTask | null = null;
  let identifier = '';
  if (ref.taskId) {
    task = await deps.taskRepository.findTask(ref.taskId);
  } else if (ref.key) {
    const parsed = parseTaskKey(ref.key);
    if (!parsed)
      throw new BadRequestException('Escreve a chave da tarefa (ex.: APP-12)');
    const project = await deps.projectRepository.findProjectByIdentifier(
      company.id,
      parsed.identifier,
    );
    if (project)
      task = await deps.taskRepository.findTaskByNumber(
        project.id,
        parsed.number,
      );
  } else {
    throw new BadRequestException('Escolhe a outra tarefa');
  }
  if (!task) throw new NotFoundException('Essa tarefa não existe');

  const project = await deps.projectRepository.findProjectBasic(task.projectId);
  if (!project || project.companyId !== company.id)
    throw new NotFoundException('Essa tarefa não existe');
  const isOwner = company.createdById === userId;
  const managesAll = await managesAllProjects(
    company,
    userId,
    deps.companyRepository,
  );
  const membership = managesAll
    ? null
    : await deps.projectRepository.findMembership(project.id, userId);
  if (!resolveProjectRole(isOwner, membership?.role, managesAll))
    throw new NotFoundException('Essa tarefa não existe');
  identifier = project.identifier;
  return { task, key: taskKey(identifier, task.number) };
}
