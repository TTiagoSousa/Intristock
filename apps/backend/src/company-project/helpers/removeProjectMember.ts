import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { assertKeepsAdmin } from './assertKeepsAdmin';

/**
 * Tira alguém do projeto (admin). As tarefas de que era responsável ficam sem responsável,
 * na mesma transação, com a mudança no histórico de cada uma.
 */
export async function removeProjectMember(
  userId: string,
  companyId: string,
  projectId: string,
  memberId: string,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
  await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'admin',
    companyRepository,
    projectRepository,
    {
      allowArchived: true,
    },
  );
  const member = await projectRepository.findMemberById(memberId);
  if (!member || member.projectId !== projectId)
    throw new NotFoundException('Essa pessoa não está no projeto');
  await assertKeepsAdmin(member, null, projectRepository);
  const unassigned = await projectRepository.removeMember(memberId, userId);
  return { id: memberId, unassigned };
}
