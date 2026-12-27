import {
  assertCompanyAccess,
  CompanyAccessPermission,
} from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';

// A regra de todas as rotas de empresa, com a frase da produção
export async function assertProductionAccess(
  userId: string,
  companyId: string,
  companyRepository: PrismaCompanyRepository,
  permission: CompanyAccessPermission,
) {
  return assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes gerir a produção de uma empresa que não é tua',
    permission,
  });
}
