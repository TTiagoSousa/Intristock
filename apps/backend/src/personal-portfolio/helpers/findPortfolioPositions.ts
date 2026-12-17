import { NotFoundException } from '@nestjs/common';
import type { CurrencyService } from 'src/currency/currency.service';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { computePositions } from './computePositions';

/**
 * As posições de um portefólio (as ações que tem e as que já teve), uma por mercado: as contas estão no
 * `computePositions`. Com `currencyId` cada posição traz também `display`, tudo nessa moeda.
 */
export async function findPortfolioPositions(
  userId: string,
  portfolioId: string,
  repository: PrismaPersonalPortfolioRepository,
  priceNow?: (market: { source: string; type: string; symbol: string }) => Promise<number | null>,
  display?: { currencyId: string; currencyService: CurrencyService },
) {
  const portfolio = await repository.findPortfolio(userId, portfolioId);
  if (!portfolio) throw new NotFoundException('Portefólio não encontrado');
  return computePositions(await repository.findTransactions(portfolioId), repository, {
    keyOf: (tx) => tx.instrumentId ?? tx.assetId,
    priceNow,
    display,
  });
}
