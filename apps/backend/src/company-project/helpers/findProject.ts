import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { projectView } from './projectView';

/** Um projeto com as colunas, os módulos, os ciclos, os membros e o papel de quem pede. */
export async function findProject(
  userId: string,
  companyId: string,
  projectId: string,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
  const { company, role, roleSource } = await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'view',
    companyRepository,
    projectRepository,
  );
  const row = await projectRepository.findProject(projectId, userId);
  if (!row) throw new NotFoundException('Projeto não encontrado');
  return projectView(
    row,
    role,
    roleSource,
    company.createdById,
    await projectRepository.findUser(company.createdById),
  );
}
