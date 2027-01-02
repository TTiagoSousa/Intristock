import type { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';

/**
 * Apaga uma transferência de dinheiro entre portefólios: as duas linhas (o mesmo `groupId`) e a penalização que a
 * saída de uma conta poupança gravou. Devolve os portefólios mexidos (para a conta poupança deles se refazer).
 */
export async function deleteCashTransfer(
  groupId: string,
  repository: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const legs = await repository.findTransferLegs(groupId);
  for (const leg of legs)
    if (leg.kind === 'transfer_out')
      await savings.deletePenaltyOf(leg.portfolioId, leg.id);
  await repository.deleteTransactions(legs.map((leg) => leg.id));
  return { portfolioIds: [...new Set(legs.map((leg) => leg.portfolioId))] };
}
