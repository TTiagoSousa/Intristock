import type { PrismaPersonalSavingsRepository } from '../../repositories/prisma/prisma-personal-savings-repository';
import { SAVINGS_PENALTY } from './planSchedule';

/**
 * A penalização de um levantamento antes do fim do prazo: um período `penalty:<transação>` e uma comissão (`fee`) no
 * dinheiro da conta, no mesmo dia do levantamento. Sai com ele (`deletePenaltyOf`) e corrige-se como as outras.
 */
export async function recordSavingsPenalty(
  savings: PrismaPersonalSavingsRepository,
  planId: string,
  withdrawal: { id: string; date: Date; externalAt: Date | null; currencyId: string; bankAccountId: string | null },
  cashAssetId: string,
  penalty: number,
) {
  if (penalty <= 0) return;
  await savings.createPenalty(planId, `penalty:${withdrawal.id}`, withdrawal.date, penalty, {
    portfolioId: planId,
    assetId: cashAssetId,
    kind: 'fee',
    date: withdrawal.date,
    externalAt: withdrawal.externalAt,
    quantity: penalty,
    price: null,
    amount: penalty,
    currencyId: withdrawal.currencyId,
    bankAccountId: withdrawal.bankAccountId,
    notes: null,
    externalType: SAVINGS_PENALTY,
  });
}
