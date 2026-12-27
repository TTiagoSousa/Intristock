import { ProjectRole } from './projectConstants';

/** O que uma rota pede dentro de um projeto: ler, mexer nas tarefas ou gerir o projeto. */
export type ProjectNeed = 'view' | 'edit' | 'admin';

/**
 * De onde vem o papel: o dono da empresa, o `projects.manage` do cargo (admin de todos os
 * projetos da empresa, mesmo fora da lista) ou a lista do projeto.
 */
export type ProjectRoleSource = 'owner' | 'manager' | 'member';

const RANK: Record<ProjectRole, number> = { viewer: 0, member: 1, admin: 2 };
const NEEDED: Record<ProjectNeed, number> = { view: 0, edit: 1, admin: 2 };

const isProjectRole = (
  value: string | null | undefined,
): value is ProjectRole =>
  value === 'admin' || value === 'member' || value === 'viewer';

/**
 * O papel de alguém num projeto: o dono da empresa e quem tem `projects.manage` contam
 * como admin, mesmo sem estar na lista; os outros têm o da lista ou nenhum (não veem o
 * projeto).
 */
export function resolveProjectRole(
  isCompanyOwner: boolean,
  memberRole: string | null | undefined,
  managesAllProjects = false,
): ProjectRole | null {
  if (isCompanyOwner || managesAllProjects) return 'admin';
  return isProjectRole(memberRole) ? memberRole : null;
}

/** De onde vem o papel de `resolveProjectRole` (o ecrã mostra-o ao lado). */
export function projectRoleSource(
  isCompanyOwner: boolean,
  memberRole: string | null | undefined,
  managesAllProjects = false,
): ProjectRoleSource | null {
  if (isCompanyOwner) return 'owner';
  if (managesAllProjects) return 'manager';
  return isProjectRole(memberRole) ? 'member' : null;
}

/** Se o papel chega para o que se pede (admin > member > viewer). */
export function roleAllows(
  role: ProjectRole | null,
  need: ProjectNeed,
): boolean {
  if (!role) return false;
  return RANK[role] >= NEEDED[need];
}
