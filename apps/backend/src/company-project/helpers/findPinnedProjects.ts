import { resolveMemberPermissions } from 'src/company/permissions/companyPermissions';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { PinnedProjectRow } from '../repositories/company-project-repository';
import { resolveProjectRole } from './projectRoles';

/** Se a pessoa ainda chega ao projeto fixado (a empresa, o cargo, o projeto). */
const stillReachable = (
  row: PinnedProjectRow,
  userId: string,
  activeCompanies: Set<string>,
) => {
  const { project } = row;
  const { company } = project;
  if (company.status === 'deleted' || !activeCompanies.has(company.id))
    return false;
  const isOwner = company.createdById === userId;
  let managesAll = isOwner;
  if (!isOwner) {
    const member = company.members[0];
    if (!member || member.status !== 'active') return false;
    const permissions = resolveMemberPermissions(member);
    if (!permissions.includes('projects.view')) return false;
    managesAll = permissions.includes('projects.manage');
  }
  return (
    resolveProjectRole(isOwner, project.members[0]?.role, managesAll) !== null
  );
};

/**
 * Os projetos fixados de quem pede, de todas as empresas, para o `/Dashboard`: o nome,
 * a empresa (slug e nome) e as tarefas abertas. Os que já não alcança ficam de fora.
 */
export async function findPinnedProjects(
  userId: string,
  projectRepository: PrismaCompanyProjectRepository,
) {
  const rows = await projectRepository.findPins(userId);
  const companyIds = [...new Set(rows.map((row) => row.project.companyId))];
  const active = await projectRepository.findCompaniesWithModule(
    companyIds,
    'projects',
  );
  return rows
    .filter((row) => stillReachable(row, userId, active))
    .map((row) => ({
      id: row.project.id,
      name: row.project.name,
      identifier: row.project.identifier,
      color: row.project.color,
      archivedAt: row.project.archivedAt,
      openTasks: row.project._count.tasks,
      company: {
        id: row.project.company.id,
        name: row.project.company.name,
        slug: row.project.company.slug,
      },
    }));
}
