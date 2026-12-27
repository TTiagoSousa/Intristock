import { Company } from 'src/generated/prisma/client/client';
import {
  CompanyPermission,
  resolveMemberPermissions,
} from 'src/company/permissions/companyPermissions';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';

export interface CompanyGrants {
  isOwner: boolean;
  has(permission: CompanyPermission): boolean;
}

/** As permissões de alguém numa empresa (o dono tem todas). */
export async function companyPermissionsOf(
  userId: string,
  company: Company,
  companyRepository: PrismaCompanyRepository,
): Promise<CompanyGrants> {
  if (company.createdById === userId) return { isOwner: true, has: () => true };
  const member = await companyRepository.findMember(company.id, userId);
  const granted = new Set(
    member && member.status === 'active'
      ? resolveMemberPermissions(member)
      : [],
  );
  return {
    isOwner: false,
    has: (permission) => granted.has(permission),
  };
}
