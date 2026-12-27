import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnCycle } from './findOwnCycle';

/** Tira um ciclo (admin): as tarefas dele ficam sem ciclo. */
export async function deleteProjectCycle(
  userId: string,
  companyId: string,
  projectId: string,
  cycleId: string,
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
  await findOwnCycle(projectId, cycleId, projectRepository);
  await projectRepository.deleteCycle(cycleId);
  return { id: cycleId };
}
