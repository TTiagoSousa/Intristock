import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';

/**
 * Tira o projeto dos fixados. Não pede acesso: quem saiu do projeto (ou da empresa)
 * também tem de conseguir tirar o atalho.
 */
export async function unpinProject(
  userId: string,
  projectId: string,
  projectRepository: PrismaCompanyProjectRepository,
) {
  await projectRepository.unpin(projectId, userId);
  return { pinned: false };
}
