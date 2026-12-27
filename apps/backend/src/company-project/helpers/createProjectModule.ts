import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { CreateModuleDto } from '../dto/company-project.dto';

/** Um módulo novo (admin). O nome é único no projeto (409). */
export async function createProjectModule(
  userId: string,
  companyId: string,
  projectId: string,
  dto: CreateModuleDto,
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
  const row = await projectRepository.findProject(projectId, userId);
  return projectRepository.createModule({
    projectId,
    name: dto.name.trim(),
    description: dto.description ?? '',
    position: row?.modules.length ?? 0,
  });
}
