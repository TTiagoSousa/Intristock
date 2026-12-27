import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { CreateStateDto } from '../dto/company-project.dto';

/** Uma coluna nova, no fim (admin). */
export async function createProjectState(
  userId: string,
  companyId: string,
  projectId: string,
  dto: CreateStateDto,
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
  const position = (await projectRepository.maxStatePosition(projectId)) + 1;
  return projectRepository.createState({
    projectId,
    name: dto.name.trim(),
    group: dto.group,
    color: dto.color ?? 0,
    phase: dto.phase?.trim() || null,
    position,
  });
}
