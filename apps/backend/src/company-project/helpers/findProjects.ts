import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { projectRoleSource, resolveProjectRole } from './projectRoles';
import { managesAllProjects } from './managesAllProjects';

/**
 * Os projetos da empresa que a pessoa vê: o dono e quem tem `projects.manage` todos (admin
 * em todos), os outros os de que são membros.
 */
export async function findProjects(
  userId: string,
  companyId: string,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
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
  const isOwner = company.createdById === userId;
  const managesAll = await managesAllProjects(
    company,
    userId,
    companyRepository,
  );
  const rows = await projectRepository.findProjects(
    companyId,
    userId,
    managesAll,
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    identifier: row.identifier,
    description: row.description,
    color: row.color,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    software: row.software,
    openTasks: row._count.tasks,
    role: resolveProjectRole(isOwner, row.members[0]?.role, managesAll),
    roleSource: projectRoleSource(isOwner, row.members[0]?.role, managesAll),
    pinned: row.pins.length > 0,
  }));
}
