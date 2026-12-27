import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { UpdateSoftwareComponentDto } from '../../dto/software-component.dto';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { findSoftwareRecord } from '../findSoftwareRecord';
import { findComponentRecord } from './findComponentRecord';
import { softwareComponentData } from './softwareComponentData';

/** Corrige uma parte de um software. */
export async function updateSoftwareComponent(
  userId: string,
  companyId: string,
  softwareId: string,
  componentId: string,
  dto: UpdateSoftwareComponentDto,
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
  return repository.updateComponent(component.id, softwareComponentData(dto));
}
