import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { findLabelRecord } from './findLabelRecord';

/** Apaga uma etiqueta: sai de todos os softwares que a tinham. */
export async function deleteSoftwareLabel(
  userId: string,
  companyId: string,
  labelId: string,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const label = await findLabelRecord(companyId, labelId, repository);
  await repository.deleteLabel(label.id);
  return { deleted: true };
}
