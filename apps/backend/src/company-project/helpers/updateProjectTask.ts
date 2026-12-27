import { UpdateTaskDto } from '../dto/company-project.dto';
import { applyTaskChanges } from './applyTaskChanges';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnTask } from './findOwnTask';
import { loadProjectContext } from './loadProjectContext';
import { ProjectDeps } from './projectDeps';
import { resolveTaskInput } from './resolveTaskInput';

/** Muda uma tarefa (também arrastá-la: `stateId` e `beforeId`/`afterId`). */
export async function updateProjectTask(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  dto: UpdateTaskDto,
  deps: ProjectDeps,
) {
  const { company } = await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'edit',
    deps.companyRepository,
    deps.projectRepository,
  );
  const current = await findOwnTask(projectId, taskId, deps.taskRepository);
  const project = await loadProjectContext(
    projectId,
    userId,
    deps.projectRepository,
  );
  const { beforeId, afterId, position, ...fields } = dto;
  const input = await resolveTaskInput(
    fields,
    project,
    company.createdById,
    taskId,
    deps.taskRepository,
  );
  return applyTaskChanges(
    current,
    project,
    input,
    { beforeId, afterId, position },
    'user',
    userId,
    deps.taskRepository,
  );
}
