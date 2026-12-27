import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';

/** Fixa o projeto no `/Dashboard` de quem pede. */
export async function pinProject(
  userId: string,
  companyId: string,
  projectId: string,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
  await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'view',
    companyRepository,
    projectRepository,
  );
  await projectRepository.pin(projectId, userId);
  return { pinned: true };
}
