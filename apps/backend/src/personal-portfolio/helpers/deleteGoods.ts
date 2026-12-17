import { NotFoundException } from '@nestjs/common';
import type { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';

/**
 * Apaga um bem (uma mota) que se registou por engano: a entrada, as avaliações, a venda, o dinheiro delas (as
 * pernas da mesma compra ou venda, `findTradeLegs`) e o próprio ativo. Devolve os portefólios mexidos.
 */
export async function deleteGoods(
  userId: string,
  assetId: string,
  repository: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const rows = await repository.findAssetRows(userId, assetId);
  if (!rows.length) throw new NotFoundException('Bem não encontrado');

  const removed = new Map(rows.map((row) => [row.id, row]));
  for (const row of rows) {
    if (row.kind !== 'buy' && row.kind !== 'sell') continue;
    for (const leg of await repository.findTradeLegs(userId, row)) removed.set(leg.id, { ...row, ...leg });
  }
  for (const row of removed.values())
    if (row.kind === 'transfer_out' || row.kind === 'withdrawal') await savings.deletePenaltyOf(row.portfolioId, row.id);
  await repository.deleteTransactions([...removed.keys()]);
  await repository.deleteOwnAsset(userId, assetId);
  return { portfolioIds: [...new Set([...removed.values()].map((row) => row.portfolioId))] };
}
