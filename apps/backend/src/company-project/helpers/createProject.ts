import { BadRequestException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { CreateProjectDto } from '../dto/company-project.dto';
import { DEFAULT_STATES } from './projectConstants';
import { projectView } from './projectView';
import { uniqueIdentifier } from './uniqueIdentifier';

/** Um projeto novo: quem o cria fica admin e entram as colunas de omissão. */
export async function createProject(
  userId: string,
  companyId: string,
  dto: CreateProjectDto,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes criar projetos numa empresa que não é tua',
      permission: 'projects.create',
      module: 'projects',
    },
  );

  const name = dto.name.trim();
  if (!name) throw new BadRequestException('Dá um nome ao projeto');
  if (
    dto.softwareId &&
    !(await projectRepository.findSoftware(companyId, dto.softwareId))
  ) {
    throw new BadRequestException('Esse software não é desta empresa');
  }
  const identifier = await uniqueIdentifier(
    companyId,
    name,
    dto.identifier,
    projectRepository,
  );

  const project = await projectRepository.createProject(
    {
      companyId,
      name,
      identifier,
      description: dto.description ?? '',
      color: dto.color ?? 0,
      softwareId: dto.softwareId ?? null,
      createdById: userId,
    },
    DEFAULT_STATES,
  );
  const row = await projectRepository.findProject(project.id, userId);
  // Quem cria fica admin na lista (o dono conta como dono)
  return projectView(
    row!,
    'admin',
    company.createdById === userId ? 'owner' : 'member',
    company.createdById,
    await projectRepository.findUser(company.createdById),
  );
}
