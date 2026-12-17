import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { findEditableCashTransaction } from './updateCashTransaction';
import { SAVINGS_MAIN_ROLES, SAVINGS_PENALTY } from './savings/planSchedule';

/**
 * Apaga uma transação de dinheiro. Das que a conta poupança gravou: a principal (o bruto dos juros, o reforço, o fim
 * do prazo) apaga o período todo e ele não volta; outra (a retenção, o pagamento) deixa o período corrigido; a
 * penalização sai com o período dela. Um levantamento à mão leva a penalização que tinha.
 */
export async function deleteCashTransaction(userId: string, transactionId: string, savings: PrismaPersonalSavingsRepository) {
  const tx = await findEditableCashTransaction(userId, transactionId, savings);
  const period = tx.savingsPeriod;
  if (period && tx.externalType === SAVINGS_PENALTY) {
    await savings.deletePeriod(period.id);
  } else if (period && tx.externalType && SAVINGS_MAIN_ROLES.includes(tx.externalType)) {
    await savings.skipPeriod(period.id);
  } else {
    await savings.deleteTransaction(tx.id);
    if (period && period.status !== 'skipped') await savings.setPeriodStatus(period.id, 'edited');
    if (!period && tx.kind === 'withdrawal') await savings.deletePenaltyOf(tx.portfolioId, tx.id);
  }
  return { portfolioIds: [tx.portfolioId, period?.planId].filter((id): id is string => !!id) };
}
