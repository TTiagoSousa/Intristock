import { CreateTaskDto } from '../dto/company-project.dto';
import { assertProjectAccess } from './assertProjectAccess';
import { insertTask } from './insertTask';
import { loadProjectContext } from './loadProjectContext';
import { ProjectDeps } from './projectDeps';
import { resolveTaskInput } from './resolveTaskInput';

/** Uma tarefa nova, de uma pessoa (member ou admin do projeto). */
export async function createProjectTask(
  userId: string,
  companyId: string,
  projectId: string,
  dto: CreateTaskDto,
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
  const project = await loadProjectContext(
    projectId,
    userId,
    deps.projectRepository,
  );
  const input = await resolveTaskInput(
    dto,
    project,
    company.createdById,
    null,
    deps.taskRepository,
  );
  return insertTask(
    project,
    { ...input, title: input.title! },
    'user',
    userId,
    { source: 'user' },
    deps.taskRepository,
  );
}
