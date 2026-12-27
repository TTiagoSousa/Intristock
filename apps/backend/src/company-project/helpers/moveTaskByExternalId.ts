import { applyTaskChanges } from './applyTaskChanges';
import { loadProjectContext } from './loadProjectContext';
import { AutomationActor } from './projectConstants';
import { ProjectDeps } from './projectDeps';
import { resolveTaskInput } from './resolveTaskInput';

/**
 * Passa para a coluna `stateId` a tarefa com este `externalId` (de um workflow ou do
 * GitHub). Sem a tarefa devolve null; a coluna tem de ser do projeto (400).
 */
export async function moveTaskByExternalId(
  projectId: string,
  externalId: string,
  stateId: string,
  actor: AutomationActor,
  deps: ProjectDeps,
) {
  const current = await deps.taskRepository.findTaskByExternalId(
    projectId,
    externalId,
  );
  if (!current) return null;
  const project = await loadProjectContext(
    projectId,
    null,
    deps.projectRepository,
  );
  const input = await resolveTaskInput(
    { stateId },
    project,
    '',
    current.id,
    deps.taskRepository,
  );
  return applyTaskChanges(
    current,
    project,
    input,
    {},
    actor,
    null,
    deps.taskRepository,
  );
}
