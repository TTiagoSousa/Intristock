import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';

/**
 * O que as definições de um projeto escolhem: as contas que podem entrar (os membros
 * ativos da empresa e o dono) e o software da empresa.
 */
export async function findProjectOptions(
  userId: string,
  companyId: string,
  projectId: string,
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
    { allowArchived: true },
  );
  const [users, software] = await Promise.all([
    projectRepository.findCompanyUsers(companyId, company.createdById),
    projectRepository.findSoftwareOptions(companyId),
  ]);
  return { users, software, ownerId: company.createdById };
}
