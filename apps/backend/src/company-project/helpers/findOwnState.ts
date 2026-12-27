import { NotFoundException } from '@nestjs/common';
import { ProjectState } from 'src/generated/prisma/client/client';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';

/** Uma coluna do projeto (senão, 404). */
export async function findOwnState(
  projectId: string,
  stateId: string,
  projectRepository: PrismaCompanyProjectRepository,
): Promise<ProjectState> {
  const state = await projectRepository.findState(stateId);
  if (!state || state.projectId !== projectId)
    throw new NotFoundException('Essa coluna não é deste projeto');
  return state;
}
