import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaPersonalPortfolioRepository } from '../../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaBrokerAllocationRepository } from '../../repositories/prisma/prisma-broker-allocation-repository';
import { applyBrokerAllocations } from './applyBrokerAllocations';

/**
 * Escolhe para que portefólio vai um ativo ou o dinheiro de uma moeda de uma ligação (nulo = o da corretora) e muda já
 * as linhas que já foram importadas, menos as escolhidas à mão. Devolve os portefólios que mudaram.
 */
export async function saveBrokerAllocation(
  userId: string,
  connectionId: string,
  dto: { assetId?: string | null; currencyId?: string | null; portfolioId: string | null },
  portfolios: PrismaPersonalPortfolioRepository,
  allocations: PrismaBrokerAllocationRepository,
) {
  const connection = await portfolios.findConnection(connectionId);
  if (!connection || connection.userId !== userId) throw new NotFoundException('Ligação não encontrada');
  const assetId = dto.assetId ?? null;
  const currencyId = dto.currencyId ?? null;
  if (!assetId === !currencyId) throw new BadRequestException('Escolhe um ativo ou uma moeda');
  if (dto.portfolioId && !(await allocations.findManualPortfolio(userId, dto.portfolioId)))
    throw new BadRequestException('Só se escolhe um portefólio manual teu');

  await allocations.saveAllocation(connectionId, { assetId, currencyId }, dto.portfolioId);
  return applyBrokerAllocations(connection, portfolios, allocations);
}
