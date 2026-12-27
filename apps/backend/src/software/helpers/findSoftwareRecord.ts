import { NotFoundException } from '@nestjs/common';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Um software da empresa pelo id ou pelo slug (o do URL da página), ou 404. */
export async function findSoftwareRecord(
  companyId: string,
  idOrSlug: string,
  repository: PrismaSoftwareRepository,
) {
  const software = UUID.test(idOrSlug)
    ? await repository.findById(companyId, idOrSlug)
    : await repository.findBySlug(companyId, idOrSlug);
  if (!software) throw new NotFoundException('Software não encontrado');
  return software;
}
