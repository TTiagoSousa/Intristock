import { NotFoundException } from '@nestjs/common';
import type { PrismaPersonalPortfolioRepository } from '../../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaBrokerAllocationRepository } from '../../repositories/prisma/prisma-broker-allocation-repository';
import { CASH_SIGN } from '../portfolioLedger';
import { isPositionRow } from './allocationTarget';

/**
 * O que uma ligação tem para escolher: cada ação (a quantidade de hoje) e o dinheiro de cada moeda (o saldo de hoje),
 * com o portefólio escolhido (nulo = o da corretora), quantas linhas foram escolhidas à mão e os portefólios manuais da
 * pessoa para onde podem ir. Com o `fromDate` da ligação, as transações contam-se só desse dia e as ações que já não
 * se têm e não mexeram desde então ficam de fora (o de antes entra no saldo desse dia, por isso escolher muda também
 * as de antes).
 */
export async function findBrokerAllocations(
  userId: string,
  connectionId: string,
  portfolios: PrismaPersonalPortfolioRepository,
  allocations: PrismaBrokerAllocationRepository,
) {
  const connection = await portfolios.findConnectionView(userId, connectionId);
  if (!connection) throw new NotFoundException('Ligação não encontrada');
  const since = connection.fromDate;
  const counts = (date: Date) => !since || date >= since;
  const [rows, saved, manual] = await Promise.all([
    allocations.findImportedRows(connectionId),
    allocations.findAllocations(connectionId),
    allocations.findManualPortfolios(userId),
  ]);
  const byAsset = new Map(saved.filter((a) => a.assetId).map((a) => [a.assetId!, a.portfolioId]));
  const byCurrency = new Map(saved.filter((a) => a.currencyId).map((a) => [a.currencyId!, a.portfolioId]));

  const assets = new Map<string, { assetId: string; name: string; ticker: string | null; isin: string | null; transactions: number; quantity: number; pinned: number }>();
  const currencies = new Map<string, { currencyId: string; shortCode: string; transactions: number; balance: number; pinned: number }>();
  for (const row of rows) {
    if (row.asset.subClass !== 'cash') {
      const item = assets.get(row.assetId) ?? {
        assetId: row.assetId,
        name: row.asset.name,
        ticker: row.asset.ticker,
        isin: row.asset.isin,
        transactions: 0,
        quantity: 0,
        pinned: 0,
      };
      if (counts(row.date)) item.transactions += 1;
      if (row.allocationPinned) item.pinned += 1;
      if (isPositionRow(row)) item.quantity += (row.kind === 'sell' ? -1 : 1) * Number(row.quantity);
      assets.set(row.assetId, item);
    }
    // O dinheiro de cada moeda: as linhas que não são da posição
    if (!isPositionRow(row)) {
      const item = currencies.get(row.currencyId) ?? {
        currencyId: row.currencyId,
        shortCode: row.currency.shortCode,
        transactions: 0,
        balance: 0,
        pinned: 0,
      };
      if (counts(row.date)) item.transactions += 1;
      item.balance += (CASH_SIGN[row.kind] ?? 0) * Number(row.amount);
      if (row.allocationPinned) item.pinned += 1;
      currencies.set(row.currencyId, item);
    }
  }

  const round = (value: number, digits = 8) => Math.round(value * 10 ** digits) / 10 ** digits;
  return {
    fromDate: since,
    assets: [...assets.values()]
      .map((item) => ({ ...item, quantity: round(item.quantity), portfolioId: byAsset.get(item.assetId) ?? null }))
      .filter((item) => item.quantity !== 0 || item.transactions > 0 || item.portfolioId)
      .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name)),
    currencies: [...currencies.values()]
      .map((item) => ({ ...item, balance: round(item.balance, 2), portfolioId: byCurrency.get(item.currencyId) ?? null }))
      .filter((item) => item.balance !== 0 || item.transactions > 0 || item.portfolioId)
      .sort((a, b) => a.shortCode.localeCompare(b.shortCode)),
    portfolios: manual,
  };
}
