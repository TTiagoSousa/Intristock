import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { CreateCycleDto } from '../dto/company-project.dto';
import { fromDay } from './fromDay';
import { toDay } from './toDay';

/** Um ciclo novo (admin), do início ao fim (inclusive). */
export async function createProjectCycle(
  userId: string,
  companyId: string,
  projectId: string,
  dto: CreateCycleDto,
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
  if (dto.endDate < dto.startDate)
    throw new BadRequestException('O ciclo acaba antes de começar');
  const cycle = await projectRepository.createCycle({
    projectId,
    name: dto.name.trim(),
    startDate: fromDay(dto.startDate)!,
    endDate: fromDay(dto.endDate)!,
  });
  return {
    id: cycle.id,
    name: cycle.name,
    startDate: toDay(cycle.startDate),
    endDate: toDay(cycle.endDate),
  };
}
