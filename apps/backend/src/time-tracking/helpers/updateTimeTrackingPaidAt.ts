import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaTimeTrackingRepository } from '../repositories/prisma/prisma-time-tracking-repository';
import { assertTimesheetAccess } from './assertTimesheetAccess';

/** Muda o dia de um pagamento nos Pagamentos da empresa (com as permissões dele). */
export type PaymentDateSetter = (userId: string, companyId: string, paymentId: string, date: string) => Promise<unknown>;

/**
 * Muda o dia em que se pagou: de um recebimento de um cliente (`settlement`) ou de um pagamento a
 * uma pessoa (`payout`). Acompanham-no o pagamento nos Pagamentos da empresa e, num pagamento a
 * uma pessoa, o ganho de quem o tem (se for quem muda: o de outra pessoa é o registo dela). As
 * horas pagas não mudam.
 */
export async function updateTimeTrackingPaidAt(
  userId: string,
  companyId: string,
  kind: 'settlement' | 'payout',
  id: string,
  paidAt: string,
  repository: PrismaTimeTrackingRepository,
  companyRepository: PrismaCompanyRepository,
  setPaymentDate: PaymentDateSetter,
) {
  await assertTimesheetAccess(userId, companyId, companyRepository, true);
  const date = new Date(`${paidAt}T00:00:00Z`);

  if (kind === 'settlement') {
    const settlement = await repository.findSettlement(companyId, id);
    if (!settlement) throw new NotFoundException('Pagamento não encontrado');
    // O fecho de períodos: nem sai de um período fechado nem entra num
    await companyRepository.assertPeriodOpen(companyId, [settlement.paidAt, date]);
    if (settlement.companyPaymentId) await setPaymentDate(userId, companyId, settlement.companyPaymentId, paidAt);
    await repository.setSettlementPaidAt(settlement.id, date);
    return { id: settlement.id, paidAt };
  }

  const payout = await repository.findPayout(companyId, id);
  if (!payout) throw new NotFoundException('Pagamento não encontrado');
  await companyRepository.assertPeriodOpen(companyId, [payout.paidAt, date]);
  if (payout.companyPaymentId) await setPaymentDate(userId, companyId, payout.companyPaymentId, paidAt);
  await repository.setPayoutPaidAt(payout.id, date);
  if (payout.personalIncome && payout.personalIncome.userId === userId)
    await repository.setPersonalIncomeDate(payout.personalIncome.id, date);
  return { id: payout.id, paidAt };
}
