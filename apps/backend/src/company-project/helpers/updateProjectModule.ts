import { Prisma } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { UpdateModuleDto } from '../dto/company-project.dto';
import { findOwnModule } from './findOwnModule';

/** Muda um módulo (admin). */
export async function updateProjectModule(
  userId: string,
  companyId: string,
  projectId: string,
  moduleId: string,
  dto: UpdateModuleDto,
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
  const data: Prisma.ProjectModuleUncheckedUpdateInput = {};
  if (dto.name !== undefined && dto.name.trim()) data.name = dto.name.trim();
  if (dto.description !== undefined) data.description = dto.description;
  if (dto.position !== undefined) data.position = dto.position;
  return projectRepository.updateModule(moduleId, data);
}
