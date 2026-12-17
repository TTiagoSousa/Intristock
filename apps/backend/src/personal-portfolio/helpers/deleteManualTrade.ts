import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { POSITION_SIGN } from './portfolioLedger';
import { serializeByKey } from './serializeByKey';

/**
 * Apaga uma compra ou uma venda feita à mão, com as pernas dela (o depósito ou o levantamento do dinheiro novo, a
 * perna de dinheiro noutro portefólio, a stablecoin com que se pagou): uma compra errada não fica para sempre. As da
 * corretora e os bens (motas) não: esses têm o caminho deles. Uma compra só sai se as vendas a seguir continuarem a
 * ter o que vender. Devolve os portefólios mexidos (para a conta poupança deles se refazer).
 */
export async function deleteManualTrade(
  userId: string,
  transactionId: string,
  repository: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const tx = await repository.findOwnTransaction(userId, transactionId);
  if (!tx) throw new NotFoundException('Transação não encontrada');
  if (tx.connectionId || tx.portfolio.source !== 'manual')
    throw new BadRequestException('Esta transação vem de uma corretora e não se apaga');
  if (tx.kind !== 'buy' && tx.kind !== 'sell') throw new BadRequestException('Só se apagam aqui compras e vendas');
  if (tx.asset.subClass === 'vehicle') throw new BadRequestException('Um bem apaga-se no painel dele');

  return serializeByKey(`${tx.portfolioId}:${tx.instrumentId ?? tx.assetId}`, async () => {
    const legs = await repository.findTradeLegs(userId, tx);
    if (!legs.some((leg) => leg.id === tx.id)) legs.push({ ...tx });
    const removed = new Set(legs.map((leg) => leg.id));

    // As posições que perdem uma compra (esta ou a stablecoin com que se pagou uma venda): sem ela, nenhuma venda
    // pode ficar a vender o que já não se tinha
    for (const leg of legs) {
      if (leg.kind !== 'buy') continue;
      const rows = await repository.findPositionRows(leg.portfolioId, leg.instrumentId, leg.assetId);
      let quantity = 0;
      for (const row of rows) {
        if (removed.has(row.id)) continue;
        quantity += (POSITION_SIGN[row.kind] ?? 0) * Number(row.quantity);
        if (quantity < -1e-9)
          throw new BadRequestException('Sem esta compra, uma venda a seguir ficava a vender o que já não se tinha');
      }
    }

    // A penalização que um levantamento de uma conta poupança gravou sai com ele
    for (const leg of legs)
      if (leg.kind === 'transfer_out' || leg.kind === 'withdrawal') await savings.deletePenaltyOf(leg.portfolioId, leg.id);
    await repository.deleteTransactions([...removed]);
    return { portfolioIds: [...new Set(legs.map((leg) => leg.portfolioId))] };
  });
}
