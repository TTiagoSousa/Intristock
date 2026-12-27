import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';

/** As etiquetas do software da empresa, por nome, com quantos softwares têm cada uma. */
export async function findSoftwareLabels(
  userId: string,
  companyId: string,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.view',
  );
  return repository.findLabels(companyId);
}
