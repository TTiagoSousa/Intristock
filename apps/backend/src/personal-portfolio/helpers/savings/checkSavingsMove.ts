import type { PrismaPersonalSavingsRepository, SavingsPlanRecord } from '../../repositories/prisma/prisma-personal-savings-repository';
import { assertSavingsMove } from './assertSavingsMove';

/**
 * Um depósito ou levantamento de dinheiro num portefólio: se ele tem as regras de uma conta poupança na moeda do
 * movimento, tem de as cumprir (`assertSavingsMove`). Devolve o plano (nulo sem ele, ou noutra moeda) e a
 * penalização de um levantamento antes do fim do prazo (0 sem ela). Vale para o dinheiro à mão e para o que sai ou
 * entra com uma compra ou venda (`transfer_out` conta como levantamento, `transfer_in` como depósito).
 */
export async function checkSavingsMove(
  portfolioId: string,
  currencyId: string,
  kind: string,
  dateIso: string,
  amount: number,
  savings: PrismaPersonalSavingsRepository,
): Promise<{ plan: SavingsPlanRecord | null; penalty: number }> {
  const plan = await savings.findPlan(portfolioId);
  if (!plan || plan.currencyId !== currencyId) return { plan: null, penalty: 0 };
  return { plan, penalty: await assertSavingsMove(plan, kind, dateIso, amount, savings) };
}
