import { NotFoundException } from '@nestjs/common';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';

/** Uma etiqueta do software da empresa, ou 404. */
export async function findLabelRecord(
  companyId: string,
  labelId: string,
  repository: PrismaSoftwareRepository,
) {
  const label = await repository.findLabel(companyId, labelId);
  if (!label) throw new NotFoundException('Etiqueta não encontrada');
  return label;
}
