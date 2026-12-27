import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { UpdateProjectMemberDto } from '../dto/company-project.dto';
import { assertKeepsAdmin } from './assertKeepsAdmin';

/** Muda o papel de alguém no projeto (admin). */
export async function updateProjectMember(
  userId: string,
  companyId: string,
  projectId: string,
  memberId: string,
  dto: UpdateProjectMemberDto,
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
  await assertKeepsAdmin(member, dto.role, projectRepository);
  return projectRepository.updateMemberRole(memberId, dto.role);
}
