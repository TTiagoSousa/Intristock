import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnComment } from './findOwnComment';
import { findOwnTask } from './findOwnTask';
import { ProjectDeps } from './projectDeps';

/** Muda um comentário: só quem o escreveu. */
export async function updateTaskComment(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  commentId: string,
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
  const comment = await findOwnComment(taskId, commentId, deps.taskRepository);
  if (comment.userId !== userId)
    throw new ForbiddenException('Só quem escreveu o comentário é que o muda');
  const text = body.trim();
  if (!text) throw new BadRequestException('Escreve o comentário');
  return deps.taskRepository.updateComment(commentId, text);
}
