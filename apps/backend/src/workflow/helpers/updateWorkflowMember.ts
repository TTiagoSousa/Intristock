import { UpdateWorkflowMemberDto } from '../dto/workflow.dto';
import { assertKeepsOwner } from './assertKeepsOwner';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { findOwnWorkflowMember } from './findOwnWorkflowMember';
import { WorkflowDeps } from './workflowDeps';

/** Muda o papel de um membro (owner); o último owner não deixa de o ser. */
export async function updateWorkflowMember(
  userId: string,
  companyId: string,
  workflowId: string,
  memberId: string,
  dto: UpdateWorkflowMemberDto,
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
  await assertKeepsOwner(member, dto.role, deps.workflowRepository);
  return deps.workflowRepository.updateMember(memberId, dto.role);
}
