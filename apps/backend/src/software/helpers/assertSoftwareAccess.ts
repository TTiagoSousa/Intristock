import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { CompanyPermission } from 'src/company/permissions/companyPermissions';

/** O módulo `software`: ligado na empresa e com a permissão da rota (ou uma da lista). */
export function assertSoftwareAccess(
  userId: string,
  companyId: string,
  companyRepository: PrismaCompanyRepository,
  permission: CompanyPermission | CompanyPermission[],
) {
  return assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver o software de uma empresa que não é tua',
    permission,
    module: 'software',
  });
}
