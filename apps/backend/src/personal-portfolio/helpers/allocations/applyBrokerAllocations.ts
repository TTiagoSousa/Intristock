import type { BrokerConnection } from 'src/generated/prisma/client/client';
import type { PrismaPersonalPortfolioRepository } from '../../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaBrokerAllocationRepository } from '../../repositories/prisma/prisma-broker-allocation-repository';
import { ensureCashPortfolio, ensureInvestPortfolio } from '../syncTrading212';
import { allocationTarget, isPositionRow } from './allocationTarget';

type Connection = Pick<BrokerConnection, 'id' | 'userId' | 'platformId' | 'externalAccountId'>;

/**
 * Põe cada linha que a ligação importou no portefólio dela (`allocationTarget`): as escolhas do ativo e da moeda, as
 * escolhidas à mão e, no resto, os da corretora. Com `reset` volta tudo aos da corretora (antes de apagar a ligação,
 * para o que foi importado não ficar solto num portefólio manual). Devolve os portefólios que mudaram.
 */
export async function applyBrokerAllocations(
  connection: Connection,
  portfolios: PrismaPersonalPortfolioRepository,
  allocations: PrismaBrokerAllocationRepository,
  options: { reset?: boolean } = {},
): Promise<string[]> {
  const [rows, saved] = await Promise.all([
    allocations.findImportedRows(connection.id),
    options.reset ? Promise.resolve([]) : allocations.findAllocations(connection.id),
  ]);
  if (!rows.length) return [];
  if (options.reset) await allocations.unpinAll(connection.id);

  const choices = { assets: new Map<string, string>(), currencies: new Map<string, string>() };
  for (const allocation of saved) {
    if (allocation.assetId) choices.assets.set(allocation.assetId, allocation.portfolioId);
    else if (allocation.currencyId) choices.currencies.set(allocation.currencyId, allocation.portfolioId);
  }

  // Os da corretora: o das posições e o do dinheiro de cada moeda (criados se ainda não houver)
  const investId = rows.some(isPositionRow) ? (await ensureInvestPortfolio(connection, portfolios)).id : '';
  const cashIds = new Map<string, string>();
  for (const row of rows)
    if (!isPositionRow(row) && !cashIds.has(row.currencyId))
      cashIds.set(row.currencyId, (await ensureCashPortfolio(connection, row.currency.shortCode, portfolios)).id);
  const fallback = (row: (typeof rows)[number]) => (isPositionRow(row) ? investId : cashIds.get(row.currencyId)!);

  const moves = new Map<string, string[]>();
  const changed = new Set<string>();
  for (const row of rows) {
    const target = allocationTarget(options.reset ? { ...row, allocationPinned: false } : row, choices, fallback);
    if (target === row.portfolioId) continue;
    moves.set(target, [...(moves.get(target) ?? []), row.id]);
    changed.add(target).add(row.portfolioId);
  }
  await allocations.moveRows(moves);
  return [...changed];
}
