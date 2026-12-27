import { assertKeepsOwner } from './assertKeepsOwner';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { findOwnWorkflowMember } from './findOwnWorkflowMember';
import { WorkflowDeps } from './workflowDeps';

/** Tira alguém do workflow (owner); o último owner não sai. */
export async function removeWorkflowMember(
  userId: string,
  companyId: string,
  workflowId: string,
  memberId: string,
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
  const member = await findOwnWorkflowMember(
    workflowId,
    memberId,
    deps.workflowRepository,
  );
  await assertKeepsOwner(member, null, deps.workflowRepository);
  await deps.workflowRepository.removeMember(memberId);
  return { removed: true };
}
