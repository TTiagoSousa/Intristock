import { WorkflowRunsQueryDto } from '../dto/workflow.dto';
import { assertWorkflowsArea } from './assertWorkflowsArea';
import { runListView } from './runListView';
import { WorkflowDeps } from './workflowDeps';

const PAGE_SIZE = 20;
/** Os papéis que veem as execuções. */
const HISTORY_ROLES = ['owner', 'editor', 'runner'];

/**
 * As execuções de todos os workflows da empresa em que podes ver as execuções (quem
 * gere todos; os outros os de que são runner ou mais), das mais recentes para trás.
 */
export async function findCompanyWorkflowRuns(
  userId: string,
  companyId: string,
  query: WorkflowRunsQueryDto,
  deps: WorkflowDeps,
) {
  const { grants } = await assertWorkflowsArea(
    userId,
    companyId,
    deps.companyRepository,
  );
  const all = grants.isOwner || grants.has('workflows.manage');
  const take = query.take ?? PAGE_SIZE;
  const page = query.page ?? 1;
  const { rows, total } = await deps.workflowRepository.findRuns(
    {
      companyId,
      ...(all
        ? {}
        : {
            workflow: {
              members: { some: { userId, role: { in: HISTORY_ROLES } } },
            },
          }),
      ...(query.workflowId ? { workflowId: query.workflowId } : {}),
      ...(query.status ? { status: query.status } : {}),
    },
    (page - 1) * take,
    take,
  );
  return { runs: rows.map(runListView), total, page, take };
}
