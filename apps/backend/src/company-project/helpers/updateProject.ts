import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { UpdateProjectDto } from '../dto/company-project.dto';
import { assertProjectAccess } from './assertProjectAccess';
import { projectView } from './projectView';
import { readProjectSettings } from './readProjectSettings';
import { uniqueIdentifier } from './uniqueIdentifier';

/** As definições gerais (admin): nome, prefixo, descrição, cor, software, coluna de entrada, etiquetas, arquivo. */
export async function updateProject(
  userId: string,
  companyId: string,
  projectId: string,
  dto: UpdateProjectDto,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
  const { company, project, roleSource } = await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'admin',
    companyRepository,
    projectRepository,
    { allowArchived: true },
  );
  const data: Prisma.CompanyProjectUncheckedUpdateInput = {};

  if (dto.name !== undefined) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Dá um nome ao projeto');
    data.name = name;
  }
  if (dto.identifier !== undefined && dto.identifier.trim()) {
    data.identifier = await uniqueIdentifier(
      companyId,
      project.name,
      dto.identifier,
      projectRepository,
      projectId,
    );
  }
  if (dto.description !== undefined) data.description = dto.description;
  if (dto.color !== undefined) data.color = dto.color;
  if (dto.softwareId !== undefined) {
    if (
      dto.softwareId &&
      !(await projectRepository.findSoftware(companyId, dto.softwareId))
    ) {
      throw new BadRequestException('Esse software não é desta empresa');
    }
    data.softwareId = dto.softwareId ?? null;
  }
  if (dto.archived !== undefined)
    data.archivedAt = dto.archived ? (project.archivedAt ?? new Date()) : null;

  if (dto.defaultStateId !== undefined || dto.labels !== undefined) {
    const settings = readProjectSettings(project.settings);
    if (dto.defaultStateId !== undefined) {
      const state = await projectRepository.findState(dto.defaultStateId);
      if (!state || state.projectId !== projectId)
        throw new BadRequestException('Essa coluna não é deste projeto');
      settings.defaultStateId = state.id;
    }
    if (dto.labels !== undefined) {
      const seen = new Set<string>();
      settings.labels = dto.labels
        .map((label) => ({ name: label.name.trim(), color: label.color }))
        .filter((label) => {
          const key = label.name.toLowerCase();
          if (!label.name || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
    }
    data.settings = settings as unknown as Prisma.InputJsonValue;
  }

  await projectRepository.updateProject(projectId, data);
  const row = await projectRepository.findProject(projectId, userId);
  if (!row) throw new NotFoundException('Projeto não encontrado');
  return projectView(
    row,
    'admin',
    roleSource,
    company.createdById,
    await projectRepository.findUser(company.createdById),
  );
}
