import { NotFoundException } from '@nestjs/common';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';

/** Uma parte de um software, ou 404. */
export async function findComponentRecord(
  softwareId: string,
  componentId: string,
  repository: PrismaSoftwareRepository,
) {
  const component = await repository.findComponent(softwareId, componentId);
  if (!component) throw new NotFoundException('Parte não encontrada');
  return component;
}
