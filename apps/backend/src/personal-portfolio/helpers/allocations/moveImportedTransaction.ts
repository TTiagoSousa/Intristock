import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaPersonalPortfolioRepository } from '../../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaBrokerAllocationRepository } from '../../repositories/prisma/prisma-broker-allocation-repository';
import { applyBrokerAllocations } from './applyBrokerAllocations';
import { pairKey } from './allocationTarget';

/**
 * Muda uma linha importada para um portefólio manual (fica escolhida à mão: as escolhas do ativo e da moeda não lhe
 * mexem) ou, com nulo, devolve-a às escolhas. Uma compra ou venda leva a perna de dinheiro com ela (e ao contrário).
 * Devolve os portefólios que mudaram.
 */
export async function moveImportedTransaction(
  userId: string,
  connectionId: string,
  transactionId: string,
  portfolioId: string | null,
  portfolios: PrismaPersonalPortfolioRepository,
  allocations: PrismaBrokerAllocationRepository,
) {
  const connection = await portfolios.findConnection(connectionId);
  if (!connection || connection.userId !== userId) throw new NotFoundException('Ligação não encontrada');
  const row = await allocations.findImportedRow(userId, connectionId, transactionId);
  if (!row?.externalId) throw new NotFoundException('Transação não encontrada');
  if (portfolioId && !(await allocations.findManualPortfolio(userId, portfolioId)))
    throw new BadRequestException('Só se escolhe um portefólio manual teu');

  const key = pairKey(row.externalId, row.externalType);
  const pair = (await allocations.findImportedRows(connectionId)).filter((item) => item.externalId && pairKey(item.externalId, item.externalType) === key);
  const ids = pair.map((item) => item.id);
  const from = pair.map((item) => item.portfolioId);

  if (portfolioId) {
    await allocations.moveRows(new Map([[portfolioId, ids]]));
    await allocations.setPinned(ids, true);
    return [...new Set([...from, portfolioId])];
  }
  await allocations.setPinned(ids, false);
  return [...new Set([...from, ...(await applyBrokerAllocations(connection, portfolios, allocations))])];
}
