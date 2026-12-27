import { Prisma } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { UpdateStateDto } from '../dto/company-project.dto';
import { findOwnState } from './findOwnState';

/** Muda o nome, o grupo, a cor ou a divisão de uma coluna (admin). */
export async function updateProjectState(
  userId: string,
  companyId: string,
  projectId: string,
  stateId: string,
  dto: UpdateStateDto,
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
  await findOwnState(projectId, stateId, projectRepository);
  const data: Prisma.ProjectStateUncheckedUpdateInput = {};
  if (dto.name !== undefined && dto.name.trim()) data.name = dto.name.trim();
  if (dto.group !== undefined) data.group = dto.group;
  if (dto.color !== undefined) data.color = dto.color;
  if (dto.phase !== undefined) data.phase = dto.phase?.trim() || null;
  return projectRepository.updateState(stateId, data);
}
