import { NotFoundException } from '@nestjs/common';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnTask } from './findOwnTask';
import { ProjectDeps } from './projectDeps';

/** Desfaz uma relação desta tarefa (de qualquer dos lados). */
export async function removeTaskRelation(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  relationId: string,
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
  const relation = await deps.taskRepository.findRelation(relationId);
  if (!relation || (relation.fromId !== taskId && relation.toId !== taskId)) {
    throw new NotFoundException('Essa relação já não existe');
  }
  await deps.taskRepository.deleteRelation(relationId, taskId, {
    userId,
    actor: 'user',
    kind: 'relation_removed',
    data: { kind: relation.kind },
  });
  return { id: relationId };
}
