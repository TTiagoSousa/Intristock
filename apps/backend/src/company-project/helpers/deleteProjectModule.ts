import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnModule } from './findOwnModule';

/** Tira um módulo (admin): as tarefas ficam, sem ele. */
export async function deleteProjectModule(
  userId: string,
  companyId: string,
  projectId: string,
  moduleId: string,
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
  );
  await findOwnModule(projectId, moduleId, projectRepository);
  await projectRepository.deleteModule(moduleId);
  return { id: moduleId };
}
