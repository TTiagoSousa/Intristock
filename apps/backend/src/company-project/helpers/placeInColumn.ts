import { PrismaProjectTaskRepository } from '../repositories/prisma/prisma-project-task-repository';
import { TaskAnchor, placeTask } from './placeTask';

/**
 * A posição de uma tarefa largada numa coluna, ao pé de `beforeId`/`afterId`. Quando
 * os vizinhos não deixam meio, renumera a coluna toda (com ela lá dentro) e devolve null.
 */
export async function placeInColumn(
  stateId: string,
  taskId: string,
  anchor: TaskAnchor,
  taskRepository: PrismaProjectTaskRepository,
): Promise<number | null> {
  const slots = await taskRepository.columnSlots(stateId);
  const placed = placeTask(slots, taskId, anchor);
  if ('position' in placed) return placed.position;
  await taskRepository.renumber(placed.order);
  return null;
}
