import { NotFoundException } from '@nestjs/common';
import { TaskWithState } from '../repositories/project-task-repository';
import { PrismaProjectTaskRepository } from '../repositories/prisma/prisma-project-task-repository';

/** Uma tarefa do projeto (senão, 404). */
export async function findOwnTask(
  projectId: string,
  taskId: string,
  taskRepository: PrismaProjectTaskRepository,
): Promise<TaskWithState> {
  const task = await taskRepository.findTask(taskId);
  if (!task || task.projectId !== projectId)
    throw new NotFoundException('Esta tarefa já não existe');
  return task;
}
