import { NotFoundException } from '@nestjs/common';
import { ProjectTaskComment } from 'src/generated/prisma/client/client';
import { PrismaProjectTaskRepository } from '../repositories/prisma/prisma-project-task-repository';

/** Um comentário da tarefa (senão, 404). */
export async function findOwnComment(
  taskId: string,
  commentId: string,
  taskRepository: PrismaProjectTaskRepository,
): Promise<ProjectTaskComment> {
  const comment = await taskRepository.findComment(commentId);
  if (!comment || comment.taskId !== taskId)
    throw new NotFoundException('Esse comentário já não existe');
  return comment;
}
