import { assertWorkflowAccess } from './assertWorkflowAccess';
import { WorkflowDeps } from './workflowDeps';

/** Apaga o workflow (owner), com as execuções, as versões e os membros. */
export async function deleteWorkflow(
  userId: string,
  companyId: string,
  workflowId: string,
  deps: WorkflowDeps,
) {
  await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'owner',
    deps.companyRepository,
    deps.workflowRepository,
  );
  await deps.workflowRepository.deleteWorkflow(workflowId);
  return { deleted: true };
}
