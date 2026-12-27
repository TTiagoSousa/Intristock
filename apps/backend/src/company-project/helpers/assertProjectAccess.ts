import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Company, CompanyProject } from 'src/generated/prisma/client/client';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { ProjectRole } from './projectConstants';
import {
  ProjectNeed,
  ProjectRoleSource,
  projectRoleSource,
  resolveProjectRole,
  roleAllows,
} from './projectRoles';
import { managesAllProjects } from './managesAllProjects';

export interface ProjectAccess {
  company: Company;
  project: CompanyProject;
  role: ProjectRole;
  isOwner: boolean;
  // O dono ou quem tem `projects.manage`: admin em todos os projetos da empresa
  managesAll: boolean;
  roleSource: ProjectRoleSource;
}

/**
 * A verificação de todas as rotas dentro de um projeto: a empresa (com o módulo
 * `projects` ligado e o `projects.view` do cargo), o projeto dela, e o papel de quem
 * pede chega para o que pede. O dono da empresa e quem tem `projects.manage` contam
 * como admin (mesmo fora da lista). Um projeto
 * arquivado só se lê (o admin desarquiva-o nas definições).
 */
export async function assertProjectAccess(
  userId: string,
  companyId: string,
  projectId: string,
  need: ProjectNeed,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
  options: { allowArchived?: boolean } = {},
): Promise<ProjectAccess> {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes ver os projetos de uma empresa que não é tua',
      permission: 'projects.view',
      module: 'projects',
    },
  );

  const project = await projectRepository.findProjectBasic(projectId);
  if (!project || project.companyId !== companyId)
    throw new NotFoundException('Projeto não encontrado');

  const isOwner = company.createdById === userId;
  const managesAll = await managesAllProjects(
    company,
    userId,
    companyRepository,
  );
  const membership = managesAll
    ? null
    : await projectRepository.findMembership(projectId, userId);
  const role = resolveProjectRole(isOwner, membership?.role, managesAll);
  const roleSource = projectRoleSource(isOwner, membership?.role, managesAll);
  // Quem não está no projeto não sabe que ele existe
  if (!role || !roleSource)
    throw new NotFoundException('Projeto não encontrado');

  if (!roleAllows(role, need)) {
    throw new ForbiddenException(
      need === 'admin'
        ? 'Só os admins do projeto é que podem mudar isto'
        : 'O teu papel neste projeto só deixa ver',
    );
  }

  if (need !== 'view') {
    if (company.status === 'inactive') {
      throw new BadRequestException(
        `A empresa "${company.name}" está desativada — reativa-a nas definições`,
      );
    }
    if (project.archivedAt && !options.allowArchived) {
      throw new BadRequestException(
        'O projeto está arquivado — desarquiva-o nas definições para voltar a mexer',
      );
    }
  }

  return { company, project, role, isOwner, managesAll, roleSource };
}
