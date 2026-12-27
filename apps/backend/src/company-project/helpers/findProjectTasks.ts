import { assertProjectAccess } from './assertProjectAccess';
import { TaskFilter, buildTaskWhere } from './buildTaskWhere';
import { ProjectDeps } from './projectDeps';
import { taskView } from './taskView';

// O quadro mostra todas: um teto só para um projeto enorme não arrastar tudo
const MAX_TASKS = 3000;

/** As tarefas de um projeto, com os filtros (coluna, responsável, prioridade, etiqueta, módulo, ciclo, pesquisa). */
export async function findProjectTasks(
  userId: string,
  companyId: string,
  projectId: string,
  filter: TaskFilter,
  deps: ProjectDeps,
) {
  const { project } = await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'view',
    deps.companyRepository,
    deps.projectRepository,
  );
  const rows = await deps.taskRepository.findTasks(
    buildTaskWhere(projectId, filter),
    MAX_TASKS,
  );
  return rows.map((row) => taskView(row, project.identifier));
}
