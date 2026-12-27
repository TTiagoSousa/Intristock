import { NotFoundException } from '@nestjs/common';
import { ProjectModule } from 'src/generated/prisma/client/client';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';

/** Um módulo do projeto (senão, 404). */
export async function findOwnModule(
  projectId: string,
  moduleId: string,
  projectRepository: PrismaCompanyProjectRepository,
): Promise<ProjectModule> {
  const module = await projectRepository.findModule(moduleId);
  if (!module || module.projectId !== projectId)
    throw new NotFoundException('Esse módulo não é deste projeto');
  return module;
}
