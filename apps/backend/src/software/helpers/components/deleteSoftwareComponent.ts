import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { findSoftwareRecord } from '../findSoftwareRecord';
import { findComponentRecord } from './findComponentRecord';

/** Tira uma parte de um software. */
export async function deleteSoftwareComponent(
  userId: string,
  companyId: string,
  softwareId: string,
  componentId: string,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const software = await findSoftwareRecord(companyId, softwareId, repository);
  const component = await findComponentRecord(
    software.id,
    componentId,
    repository,
  );
  await repository.deleteComponent(component.id);
  return { deleted: true };
}
