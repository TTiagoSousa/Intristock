import { BadRequestException, ConflictException } from '@nestjs/common';
import { AddWorkflowMemberDto } from '../dto/workflow.dto';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { WorkflowDeps } from './workflowDeps';

/** Põe alguém no workflow (owner): um membro ativo da empresa com conta, ou o dono. */
export async function addWorkflowMember(
  userId: string,
  companyId: string,
  workflowId: string,
  dto: AddWorkflowMemberDto,
  deps: WorkflowDeps,
) {
  const { company } = await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'owner',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const users = await deps.workflowRepository.findCompanyUsers(
    companyId,
    company.createdById,
  );
  if (!users.some((user) => user.id === dto.userId))
    throw new BadRequestException(
      'Só entram no workflow os membros ativos da empresa',
    );
  if (await deps.workflowRepository.findMembership(workflowId, dto.userId))
    throw new ConflictException('Essa pessoa já está no workflow');
  return deps.workflowRepository.addMember(workflowId, dto.userId, dto.role);
}
