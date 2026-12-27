import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyProductionRepository } from '../repositories/prisma/prisma-company-production-repository';

/** A produção, que tem de ser desta empresa (de outra responde como se não existisse). */
export async function loadProductionInCompany(
  companyId: string,
  productionId: string,
  productionRepository: PrismaCompanyProductionRepository,
) {
  const production = await productionRepository.findById(productionId);
  if (!production || production.companyId !== companyId) {
    throw new NotFoundException('Produção não encontrada');
  }
  return production;
}
