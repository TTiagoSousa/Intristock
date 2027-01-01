import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';

/** As apps ligadas da empresa: ver lê (`apps.view` ou `apps.connect`), o resto grava (`apps.connect`). */
export function assertGoogleAccess(
  userId: string,
  companyId: string,
  companyRepository: PrismaCompanyRepository,
  write: boolean,
) {
  return assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver as apps ligadas de uma empresa que não é tua',
    permission: write ? 'apps.connect' : ['apps.view', 'apps.connect'],
  });
}
