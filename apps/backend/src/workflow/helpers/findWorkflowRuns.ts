import { WorkflowRunsQueryDto } from '../dto/workflow.dto';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { runListView } from './runListView';
import { WorkflowDeps } from './workflowDeps';

const PAGE_SIZE = 20;

/** As execuções de um workflow (runner), das mais recentes para trás, às páginas. */
export async function findWorkflowRuns(
  userId: string,
  companyId: string,
  workflowId: string,
  query: WorkflowRunsQueryDto,
  deps: WorkflowDeps,
) {
  await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'history',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const take = query.take ?? PAGE_SIZE;
  const page = query.page ?? 1;
  const { rows, total } = await deps.workflowRepository.findRuns(
    { workflowId, ...(query.status ? { status: query.status } : {}) },
    (page - 1) * take,
    take,
  );
  return { runs: rows.map(runListView), total, page, take };
}
