import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGoogleRepository } from '../repositories/prisma/prisma-google-repository';
import { assertGoogleAccess } from './assertGoogleAccess';
import { googleConnectionView } from './googleConnectionView';

/** As contas Google da empresa (todas ou de uma app). */
export async function findGoogleConnections(
  userId: string,
  companyId: string,
  kind: string | undefined,
  repository: PrismaGoogleRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertGoogleAccess(userId, companyId, companyRepository, false);
  const rows = await repository.findConnections(companyId, kind);
  return rows.map(googleConnectionView);
}
