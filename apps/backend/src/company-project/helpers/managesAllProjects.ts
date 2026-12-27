import { Company } from 'src/generated/prisma/client/client';
import { resolveMemberPermissions } from 'src/company/permissions/companyPermissions';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';

/**
 * Se quem pede gere todos os projetos da empresa: o dono, ou um membro ativo com o
 * `projects.manage` (cargo + extra − tiradas). Esses são admin em todos e veem-nos todos.
 */
export async function managesAllProjects(
  company: Company,
  userId: string,
  companyRepository: PrismaCompanyRepository,
): Promise<boolean> {
  if (company.createdById === userId) return true;
  const member = await companyRepository.findMember(company.id, userId);
  if (!member || member.status !== 'active') return false;
  return resolveMemberPermissions(member).includes('projects.manage');
}
