import { ForbiddenException } from '@nestjs/common';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnComment } from './findOwnComment';
import { findOwnTask } from './findOwnTask';
import { ProjectDeps } from './projectDeps';

/** Apaga um comentário: quem o escreveu ou um admin do projeto. */
export async function deleteTaskComment(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  commentId: string,
  deps: ProjectDeps,
) {
  const { role } = await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'edit',
    deps.companyRepository,
    deps.projectRepository,
  );
  await findOwnTask(projectId, taskId, deps.taskRepository);
  const comment = await findOwnComment(taskId, commentId, deps.taskRepository);
  if (comment.userId !== userId && role !== 'admin') {
    throw new ForbiddenException(
      'Só quem escreveu o comentário (ou um admin) é que o apaga',
    );
  }
  await deps.taskRepository.deleteComment(commentId);
  return { id: commentId };
}
