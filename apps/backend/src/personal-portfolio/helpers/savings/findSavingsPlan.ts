import { NotFoundException } from '@nestjs/common';
import { isoDay } from 'src/utils/dates';
import type { PrismaPersonalPortfolioRepository } from '../../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaPersonalSavingsRepository, SavingsPlanRecord } from '../../repositories/prisma/prisma-personal-savings-repository';
import { planSchedule, toSavingsTerms, toStoredPeriods } from './planSchedule';
import { termAt } from './savingsSchedule';

// Quantos períodos para trás e para a frente vão para o ecrã
const PAST_LIMIT = 60;
const FUTURE_LIMIT = 12;

const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));
const dayOrNull = (value: Date | null) => (value ? isoDay(value) : null);

/** O plano como vai para o browser: os números em `number` e as datas em YYYY-MM-DD. */
export function savingsPlanView(plan: SavingsPlanRecord) {
  return {
    portfolioId: plan.portfolioId,
    product: plan.product,
    currency: plan.currency,
    currencyId: plan.currencyId,
    bankAccountId: plan.bankAccountId,
    startDate: isoDay(plan.startDate),
    termLength: plan.termLength,
    termUnit: plan.termUnit,
    renewal: plan.renewal,
    maxRenewals: plan.maxRenewals,
    maturityTarget: plan.maturityTarget,
    maturityPortfolioId: plan.maturityPortfolioId,
    minOpening: num(plan.minOpening),
    minBalance: num(plan.minBalance),
    maxBalance: num(plan.maxBalance),
    topUps: plan.topUps,
    topUpMin: num(plan.topUpMin),
    topUpMax: num(plan.topUpMax),
    topUpTotalMax: num(plan.topUpTotalMax),
    topUpUntil: dayOrNull(plan.topUpUntil),
    withdrawals: plan.withdrawals,
    penalty: plan.penalty,
    penaltyValue: num(plan.penaltyValue),
    payEvery: plan.payEvery,
    payUnit: plan.payUnit,
    payDay: plan.payDay,
    capitalize: plan.capitalize,
    capitalizeFrom: dayOrNull(plan.capitalizeFrom),
    payoutTarget: plan.payoutTarget,
    payoutPortfolioId: plan.payoutPortfolioId,
    dayCount: plan.dayCount,
    taxPct: Number(plan.taxPct),
    confirmPayments: plan.confirmPayments,
    generateFrom: isoDay(plan.generateFrom),
    syncedAt: plan.syncedAt,
    lastError: plan.lastError,
    rates: plan.rates.map((rate) => ({
      fromDate: isoDay(rate.fromDate),
      kind: rate.kind,
      ratePct: Number(rate.ratePct),
      spreadPct: Number(rate.spreadPct),
      indexTenor: rate.indexTenor,
      reviewEveryMonths: rate.reviewEveryMonths,
      tiers: rate.tiers,
      tierMode: rate.tierMode,
    })),
    contributions: plan.contributions.map((c) => ({
      id: c.id,
      amount: Number(c.amount),
      everyMonths: c.everyMonths,
      day: c.day,
      fromDate: isoDay(c.fromDate),
      toDate: dayOrNull(c.toDate),
      bankAccountId: c.bankAccountId,
      active: c.active,
    })),
  };
}

/**
 * A conta poupança de um portefólio: as regras, o resumo de hoje (saldo, juros a correr, o próximo pagamento, a
 * projeção até ao fim do prazo, o prazo e as renovações), os períodos — o que o motor calculou e o que ficou gravado,
 * com o estado — e os próximos. Sem conta, `plan` nulo.
 */
export async function findSavingsPlan(
  userId: string,
  portfolioId: string,
  portfolios: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const portfolio = await portfolios.findPortfolio(userId, portfolioId);
  if (!portfolio) throw new NotFoundException('Portefólio não encontrado');
  const plan = await savings.findPlan(portfolioId);
  if (!plan) return { plan: null };

  const today = isoDay(new Date());
  const [moves, periods] = await Promise.all([savings.findMoves(portfolioId, plan.currencyId), savings.findPeriods(portfolioId)]);
  const schedule = planSchedule(plan, moves, periods, today);
  const terms = toSavingsTerms(plan);
  const term = termAt(terms, today);
  const stored = new Map(periods.map((period) => [period.key, period]));
  const paid = new Map(toStoredPeriods(portfolioId, periods).map((period) => [period.key, period]));

  const rows = schedule.events.map((event) => {
    const period = stored.get(event.key);
    const kept = paid.get(event.key);
    return {
      key: event.key,
      kind: event.kind,
      date: event.date,
      startDate: event.startDate,
      ratePct: event.ratePct,
      capitalized: event.capitalized,
      computed: { gross: event.gross, tax: event.tax },
      // Um proposto ainda não tem nada gravado
      recorded: period && kept && period.status !== 'proposed' ? { gross: kept.gross, tax: kept.tax, fee: kept.fee ?? 0 } : null,
      periodId: period?.id ?? null,
      status: period?.status ?? null,
      before: event.before,
      future: event.future,
    };
  });
  const past = rows.filter((row) => !row.future);
  const penalties = periods
    .filter((period) => period.kind === 'penalty')
    .map((period) => ({
      periodId: period.id,
      key: period.key,
      date: isoDay(period.date),
      computed: Number(period.computedGross),
      recorded: period.transactions.reduce((sum, tx) => sum + Number(tx.amount), 0),
      status: period.status,
    }));
  const { balance, accrued, nextPayment, projected, termEnd, status } = schedule;
  return {
    plan: savingsPlanView(plan),
    summary: {
      balance,
      accrued,
      nextPayment,
      projected,
      termEnd,
      status,
      termStart: term?.start ?? null,
      renewals: term?.renewals ?? 0,
      // O prazo de agora é o último (no fim, acaba)
      lastTerm: term ? terms.renewal === 'none' || (terms.maxRenewals !== null && term.renewals >= terms.maxRenewals) : null,
      rate: plan.rates.length ? savingsPlanView(plan).rates.filter((r) => r.fromDate <= today).pop() ?? null : null,
    },
    periods: past.slice(-PAST_LIMIT).reverse(),
    upcoming: rows.filter((row) => row.future).slice(0, FUTURE_LIMIT),
    penalties,
  };
}
