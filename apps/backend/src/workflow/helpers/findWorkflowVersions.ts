import { assertWorkflowAccess } from './assertWorkflowAccess';
import { WorkflowDeps } from './workflowDeps';

/** As versões guardadas (as 30 últimas), da mais recente para trás, com quem guardou. */
export async function findWorkflowVersions(
  userId: string,
  companyId: string,
  workflowId: string,
  deps: WorkflowDeps,
) {
  await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'view',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const versions = await deps.workflowRepository.findVersions(workflowId);
  const users = await deps.workflowRepository.findUsers([
    ...new Set(
      versions.flatMap((version) =>
        version.createdById ? [version.createdById] : [],
      ),
    ),
  ]);
  return versions.map((version) => ({
    id: version.id,
    createdAt: version.createdAt,
    createdBy: users.find((user) => user.id === version.createdById) ?? null,
    nodes: version.nodes,
    edges: version.edges,
    settings: version.settings,
  }));
}
