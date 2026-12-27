import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { UpdateSoftwareLabelDto } from '../../dto/software-label.dto';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { findLabelRecord } from './findLabelRecord';

/** Muda o nome ou a cor de uma etiqueta (vale em todos os softwares que a têm). */
export async function updateSoftwareLabel(
  userId: string,
  companyId: string,
  labelId: string,
  dto: UpdateSoftwareLabelDto,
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
  return repository.updateLabel(label.id, {
    ...(dto.name !== undefined && { name: dto.name.trim() }),
    ...(dto.color !== undefined && { color: dto.color }),
  });
}
