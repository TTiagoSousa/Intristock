import { WorkflowListQueryDto } from '../dto/workflow.dto';
import { assertWorkflowsArea } from './assertWorkflowsArea';
import { resolveWorkflowRole } from './workflowRoles';
import { workflowListView } from './workflowView';
import { WorkflowDeps } from './workflowDeps';

/**
 * Os workflows que vês: quem tem `workflows.manage` (e o dono) todos, os outros os de
 * que são membros. Filtra pelo software, pelo projeto, ligado ou não e o estado da
 * última execução.
 */
export async function findWorkflows(
  userId: string,
  companyId: string,
  query: WorkflowListQueryDto,
  deps: WorkflowDeps,
) {
  const { grants } = await assertWorkflowsArea(
    userId,
    companyId,
    deps.companyRepository,
  );
  const all = grants.isOwner || grants.has('workflows.manage');
  const rows = await deps.workflowRepository.findWorkflows(
    companyId,
    userId,
    all,
    {
      softwareId: query.softwareId,
      projectId: query.projectId,
      enabled:
        query.enabled === undefined ? undefined : query.enabled === 'true',
    },
  );
  return rows
    .map((row) =>
      workflowListView(
        row,
        resolveWorkflowRole(grants.isOwner, all, row.members[0]?.role) ??
          'viewer',
      ),
    )
    .filter(
      (item) =>
        !query.status ||
        (query.status === 'none'
          ? !item.lastRun
          : item.lastRun?.status === query.status),
    );
}
