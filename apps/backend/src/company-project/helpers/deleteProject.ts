import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';

/** Apaga o projeto com as colunas, as tarefas e o resto (admin). */
export async function deleteProject(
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
    'admin',
    companyRepository,
    projectRepository,
    {
      allowArchived: true,
    },
  );
  await projectRepository.deleteProject(projectId);
  return { id: projectId };
}
