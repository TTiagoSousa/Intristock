import { BadRequestException } from '@nestjs/common';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnTask } from './findOwnTask';
import { ProjectDeps } from './projectDeps';

/** Um comentário de uma pessoa numa tarefa. */
export async function addTaskComment(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  body: string,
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
  const text = body.trim();
  if (!text) throw new BadRequestException('Escreve o comentário');
  return deps.taskRepository.createComment(
    { taskId, userId, author: 'user', body: text },
    { userId, actor: 'user', kind: 'comment' },
  );
}
