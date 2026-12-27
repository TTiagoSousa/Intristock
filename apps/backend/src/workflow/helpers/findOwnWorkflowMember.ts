import { NotFoundException } from '@nestjs/common';
import { CompanyWorkflowMember } from 'src/generated/prisma/client/client';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';

/** Um membro deste workflow (404 se for de outro). */
export async function findOwnWorkflowMember(
  workflowId: string,
  memberId: string,
  repository: PrismaWorkflowRepository,
): Promise<CompanyWorkflowMember> {
  const member = await repository.findMemberById(memberId);
  if (!member || member.workflowId !== workflowId)
    throw new NotFoundException('Membro não encontrado');
  return member;
}
