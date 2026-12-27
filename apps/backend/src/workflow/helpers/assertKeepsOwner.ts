import { BadRequestException } from '@nestjs/common';
import { CompanyWorkflowMember } from 'src/generated/prisma/client/client';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { leavesWithoutOwner } from './workflowRoles';

/** Fica sempre um owner na lista: o último não sai nem deixa de o ser. */
export async function assertKeepsOwner(
  member: CompanyWorkflowMember,
  nextRole: string | null,
  repository: PrismaWorkflowRepository,
): Promise<void> {
  if (member.role !== 'owner' || nextRole === 'owner') return;
  const owners = await repository.countOwners(member.workflowId);
  if (leavesWithoutOwner(member.role, nextRole, owners))
    throw new BadRequestException(
      'O workflow fica sempre com um owner — põe outro antes',
    );
}
