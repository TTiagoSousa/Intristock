import { BadRequestException } from '@nestjs/common';
import type { PrismaPersonalSavingsRepository, SavingsPlanRecord } from '../../repositories/prisma/prisma-personal-savings-repository';
import { planSchedule, toSavingsRates, toSavingsTerms } from './planSchedule';
import { earlyWithdrawalPenalty, round2, termAt, type SavingsTerms } from './savingsSchedule';

const money = (value: number) => value.toFixed(2);

/**
 * As regras do banco num depósito ou levantamento à mão numa conta poupança (na moeda dela): a abertura com o
 * mínimo, os reforços (permitidos, o mínimo e o máximo de cada um, até quando e o total), o saldo máximo; os
 * levantamentos antes do fim do prazo (não, só tudo ou uma parte que deixe o mínimo) e nunca mais do que há.
 * Devolve a penalização de um levantamento antes do fim do prazo (0 sem ela). `ignoreTransactionId` deixa de fora a
 * transação que se está a corrigir.
 */
export async function assertSavingsMove(
  plan: SavingsPlanRecord,
  kind: string,
  dateIso: string,
  amount: number,
  savings: PrismaPersonalSavingsRepository,
  ignoreTransactionId?: string,
) {
  if (kind !== 'deposit' && kind !== 'withdrawal') return 0;
  const [allMoves, periods] = await Promise.all([savings.findMoves(plan.portfolioId, plan.currencyId), savings.findPeriods(plan.portfolioId)]);
  const moves = allMoves.filter((move) => move.id !== ignoreTransactionId);
  const schedule = planSchedule(plan, moves, periods, dateIso);
  const balance = schedule.balance;
  const terms: SavingsTerms = toSavingsTerms(plan);
  const term = termAt(terms, dateIso);
  const running = !!term && dateIso >= term.start && dateIso < term.end && schedule.status === 'active';

  if (kind === 'deposit') {
    if (schedule.status === 'matured') throw new BadRequestException('O prazo acabou: esta conta já não aceita depósitos');
    if (balance <= 0) {
      const minOpening = plan.minOpening === null ? null : Number(plan.minOpening);
      if (minOpening && amount < minOpening) throw new BadRequestException(`A abertura é de pelo menos ${money(minOpening)}`);
    } else {
      if (plan.topUps === 'none') throw new BadRequestException('Esta conta não aceita reforços');
      if (plan.topUps === 'limited') {
        const min = plan.topUpMin === null ? null : Number(plan.topUpMin);
        const max = plan.topUpMax === null ? null : Number(plan.topUpMax);
        if (min && amount < min) throw new BadRequestException(`Cada reforço é de pelo menos ${money(min)}`);
        if (max && amount > max) throw new BadRequestException(`Cada reforço é no máximo de ${money(max)}`);
        if (plan.topUpUntil && dateIso > plan.topUpUntil.toISOString().slice(0, 10))
          throw new BadRequestException('Já passou o último dia para reforçar');
        if (plan.topUpTotalMax !== null) {
          // Os depósitos depois do primeiro e os reforços programados até este dia
          const deposits = moves.filter((move) => move.kind === 'deposit' && move.date.toISOString().slice(0, 10) <= dateIso);
          const scheduled = schedule.events.filter((e) => e.kind === 'contribution' && !e.future).reduce((sum, e) => sum + e.effectiveGross, 0);
          const total = deposits.slice(1).reduce((sum, move) => sum + Number(move.amount), 0) + scheduled + amount;
          if (total > Number(plan.topUpTotalMax) + 0.005)
            throw new BadRequestException(`Os reforços juntos não passam de ${money(Number(plan.topUpTotalMax))}`);
        }
      }
    }
    if (plan.maxBalance !== null && balance + amount > Number(plan.maxBalance) + 0.005)
      throw new BadRequestException(`O saldo máximo desta conta é ${money(Number(plan.maxBalance))} (tem ${money(balance)})`);
    return 0;
  }

  if (amount > balance + 0.005) throw new BadRequestException(`Só há ${money(balance)} na conta a ${dateIso}`);
  const total = Math.abs(balance - amount) < 0.005;
  if (running) {
    if (plan.withdrawals === 'none') throw new BadRequestException('Antes do fim do prazo não se levanta');
    if (plan.withdrawals === 'total_only' && !total)
      throw new BadRequestException(`Antes do fim do prazo só se levanta tudo (${money(balance)})`);
  }
  const minBalance = plan.minBalance === null ? null : Number(plan.minBalance);
  if (!total && minBalance && balance - amount < minBalance - 0.005)
    throw new BadRequestException(`A conta tem de ficar com pelo menos ${money(minBalance)} (ou levanta-se tudo)`);
  if (!running) return 0;
  return round2(
    earlyWithdrawalPenalty({
      terms,
      rates: toSavingsRates(plan),
      penalty: plan.penalty as Parameters<typeof earlyWithdrawalPenalty>[0]['penalty'],
      penaltyValue: plan.penaltyValue === null ? null : Number(plan.penaltyValue),
      date: dateIso,
      amount,
    }),
  );
}
