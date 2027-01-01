import { NotFoundException } from '@nestjs/common';
import { PrismaGoogleRepository } from '../repositories/prisma/prisma-google-repository';

/** Uma ligação desta empresa (e, com `kind`, desta app); outra é um 404. */
export async function findGoogleConnectionOfCompany(
  companyId: string,
  connectionId: string,
  repository: PrismaGoogleRepository,
  kind?: string,
) {
  const connection = await repository.findConnection(companyId, connectionId);
  if (!connection || (kind && connection.kind !== kind))
    throw new NotFoundException('Ligação não encontrada');
  return connection;
}
