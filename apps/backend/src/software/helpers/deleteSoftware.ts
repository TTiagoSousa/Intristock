import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from './assertSoftwareAccess';
import { findSoftwareRecord } from './findSoftwareRecord';

/**
 * Apaga um software. Os pagamentos ficam na empresa (sem o software nem a categoria) e os
 * repositórios, os projetos e os workflows ficam sem ele.
 */
export async function deleteSoftware(
  userId: string,
  companyId: string,
  softwareId: string,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.delete',
  );
  const software = await findSoftwareRecord(companyId, softwareId, repository);
  await repository.delete(software.id);
  return { deleted: true };
}
