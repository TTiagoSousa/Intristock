import { NotFoundException } from '@nestjs/common';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnTask } from './findOwnTask';
import { ProjectDeps } from './projectDeps';

/** Tira um link de uma tarefa. */
export async function removeTaskLink(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  linkId: string,
  deps: ProjectDeps,
) {
  await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'edit',
    deps.companyRepository,
    deps.projectRepository,
  );
  await findOwnTask(projectId, taskId, deps.taskRepository);
  const link = await deps.taskRepository.findLink(linkId);
  if (!link || link.taskId !== taskId)
    throw new NotFoundException('Esse link já não existe');
  await deps.taskRepository.deleteLink(linkId, {
    userId,
    actor: 'user',
    kind: 'link_removed',
    data: { title: link.title },
  });
  return { id: linkId };
}
