import { NotFoundException } from '@nestjs/common';
import { ProjectCycle } from 'src/generated/prisma/client/client';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';

/** Um ciclo do projeto (senão, 404). */
export async function findOwnCycle(
  projectId: string,
  cycleId: string,
  projectRepository: PrismaCompanyProjectRepository,
): Promise<ProjectCycle> {
  const cycle = await projectRepository.findCycle(cycleId);
  if (!cycle || cycle.projectId !== projectId)
    throw new NotFoundException('Esse ciclo não é deste projeto');
  return cycle;
}
