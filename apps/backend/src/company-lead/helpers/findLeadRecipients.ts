import { resolveMemberPermissions } from 'src/company/permissions/companyPermissions';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';

/**
 * Quem recebe hoje os avisos das Leads de uma empresa (os mesmos que podem ter leads, como no `findLeadPeople`): o
 * dono e os membros ativos com conta que trabalham nas leads (`leads.work`). Para cada um, se vê as colunas pessoais
 * (`data.personal`; o dono vê), para o texto do aviso as esconder a quem não as vê.
 */
export async function findLeadRecipients(
  companyRepository: PrismaCompanyRepository,
  company: { id: string; createdById: string },
): Promise<Map<string, { canSeePersonal: boolean }>> {
  const recipients = new Map<string, { canSeePersonal: boolean }>();
  for (const member of await companyRepository.findMembersByCompanyId(company.id)) {
    if (!member.userId || member.status !== 'active') continue;
    const permissions = resolveMemberPermissions(member);
    if (permissions.includes('leads.work')) recipients.set(member.userId, { canSeePersonal: permissions.includes('data.personal') });
  }
  recipients.set(company.createdById, { canSeePersonal: true });
  return recipients;
}
