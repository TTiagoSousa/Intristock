import { assertProjectAccess } from './assertProjectAccess';
import { findOwnTask } from './findOwnTask';
import { ProjectDeps } from './projectDeps';

/** Apaga uma tarefa: as sub-tarefas ficam soltas, os comentários e o resto vão com ela. */
export async function deleteProjectTask(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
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
  await deps.taskRepository.deleteTask(taskId);
  return { id: taskId };
}
