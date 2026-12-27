import { Prisma } from 'src/generated/prisma/client/client';
import { parseTaskKey } from './taskKey';

export interface TaskFilter {
  stateId?: string;
  assigneeId?: string;
  priority?: string;
  label?: string;
  moduleId?: string;
  cycleId?: string;
  parentId?: string;
  search?: string;
}

/**
 * O `where` da lista de tarefas de um projeto. `assigneeId` "none" e `cycleId` "none"
 * são as sem responsável / sem ciclo; uma pesquisa como "APP-12" (ou "12") vai pelo
 * número, as outras pelo título e pela descrição.
 */
export function buildTaskWhere(
  projectId: string,
  filter: TaskFilter,
): Prisma.ProjectTaskWhereInput {
  const where: Prisma.ProjectTaskWhereInput = { projectId };
  if (filter.stateId) where.stateId = filter.stateId;
  if (filter.priority) where.priority = filter.priority;
  if (filter.assigneeId)
    where.assigneeId = filter.assigneeId === 'none' ? null : filter.assigneeId;
  if (filter.cycleId)
    where.cycleId = filter.cycleId === 'none' ? null : filter.cycleId;
  if (filter.label) where.labels = { has: filter.label };
  if (filter.moduleId) where.modules = { some: { moduleId: filter.moduleId } };
  if (filter.parentId) where.parentId = filter.parentId;

  const words = filter.search?.trim();
  if (words) {
    const key = parseTaskKey(words);
    const number = key
      ? key.number
      : /^\d+$/.test(words)
        ? Number(words)
        : null;
    const text: Prisma.ProjectTaskWhereInput[] = [
      { title: { contains: words, mode: 'insensitive' } },
      { description: { contains: words, mode: 'insensitive' } },
    ];
    where.OR =
      number !== null && number <= 2_147_483_647 ? [{ number }, ...text] : text;
  }
  return where;
}
