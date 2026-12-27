import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { UpdateCycleDto } from '../dto/company-project.dto';
import { findOwnCycle } from './findOwnCycle';
import { fromDay } from './fromDay';
import { toDay } from './toDay';

/** Muda um ciclo (admin). */
export async function updateProjectCycle(
  userId: string,
  companyId: string,
  projectId: string,
  cycleId: string,
  dto: UpdateCycleDto,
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
  const current = await findOwnCycle(projectId, cycleId, projectRepository);
  const startDate = dto.startDate ?? toDay(current.startDate)!;
  const endDate = dto.endDate ?? toDay(current.endDate)!;
  if (endDate < startDate)
    throw new BadRequestException('O ciclo acaba antes de começar');
  const cycle = await projectRepository.updateCycle(cycleId, {
    ...(dto.name?.trim() ? { name: dto.name.trim() } : {}),
    startDate: fromDay(startDate)!,
    endDate: fromDay(endDate)!,
  });
  return {
    id: cycle.id,
    name: cycle.name,
    startDate: toDay(cycle.startDate),
    endDate: toDay(cycle.endDate),
  };
}
