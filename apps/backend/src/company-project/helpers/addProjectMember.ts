import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { AddProjectMemberDto } from '../dto/company-project.dto';

/** Põe alguém no projeto (admin): só um membro ativo da empresa com conta, ou o dono. */
export async function addProjectMember(
  userId: string,
  companyId: string,
  projectId: string,
  dto: AddProjectMemberDto,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
  const { company } = await assertProjectAccess(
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
  const users = await projectRepository.findCompanyUsers(
    companyId,
    company.createdById,
  );
  if (!users.some((user) => user.id === dto.userId)) {
    throw new BadRequestException(
      'Só entram no projeto os membros ativos da empresa',
    );
  }
  if (await projectRepository.findMembership(projectId, dto.userId)) {
    throw new ConflictException('Essa pessoa já está no projeto');
  }
  return projectRepository.addMember(projectId, dto.userId, dto.role);
}
