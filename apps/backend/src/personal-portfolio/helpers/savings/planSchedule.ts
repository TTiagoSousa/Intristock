import { isoDay } from 'src/utils/dates';
import { CASH_SIGN } from '../portfolioLedger';
import type { SavingsPeriodRecord, SavingsPlanRecord } from '../../repositories/prisma/prisma-personal-savings-repository';
import {
  buildSavingsSchedule,
  round2,
  type SavingsContribution,
  type SavingsMove,
  type SavingsRate,
  type SavingsTerms,
  type SavingsTier,
  type SavingsUnit,
  type StoredSavingsPeriod,
} from './savingsSchedule';

const day = (value: Date | null | undefined) => (value ? isoDay(value) : null);

// Os papéis das transações que a conta grava (no `externalType`)
export const SAVINGS_GROSS = 'savings_gross';
export const SAVINGS_TAX = 'savings_tax';
export const SAVINGS_PAYOUT = 'savings_payout';
export const SAVINGS_PAYOUT_IN = 'savings_payout_in';
export const SAVINGS_CONTRIBUTION = 'savings_contribution';
export const SAVINGS_MATURITY = 'savings_maturity';
export const SAVINGS_MATURITY_IN = 'savings_maturity_in';
export const SAVINGS_PENALTY = 'savings_penalty';
/** As despesas de um recebimento de juros confirmado (uma comissão do banco). */
export const SAVINGS_FEE = 'savings_fee';
/** A linha principal de cada período: apagá-la apaga o período (não volta). */
export const SAVINGS_MAIN_ROLES = [SAVINGS_GROSS, SAVINGS_CONTRIBUTION, SAVINGS_MATURITY];

/** As regras do plano como o motor as lê. */
export function toSavingsTerms(plan: SavingsPlanRecord): SavingsTerms {
  return {
    startDate: isoDay(plan.startDate),
    termLength: plan.termLength,
    termUnit: plan.termUnit as SavingsUnit,
    renewal: plan.renewal as SavingsTerms['renewal'],
    maxRenewals: plan.maxRenewals,
    payEvery: plan.payEvery,
    payUnit: plan.payUnit as SavingsUnit,
    payDay: plan.payDay,
    capitalize: plan.capitalize,
    capitalizeFrom: day(plan.capitalizeFrom),
    payoutTarget: plan.payoutTarget as SavingsTerms['payoutTarget'],
    dayCount: plan.dayCount as SavingsTerms['dayCount'],
    taxPct: Number(plan.taxPct),
    maturityTarget: plan.maturityTarget as SavingsTerms['maturityTarget'],
    generateFrom: isoDay(plan.generateFrom),
  };
}

export function toSavingsRates(plan: SavingsPlanRecord): SavingsRate[] {
  return plan.rates.map((rate) => ({
    fromDate: isoDay(rate.fromDate),
    kind: rate.kind as SavingsRate['kind'],
    ratePct: Number(rate.ratePct),
    spreadPct: Number(rate.spreadPct),
    tiers: Array.isArray(rate.tiers) ? (rate.tiers as SavingsTier[]) : null,
    tierMode: rate.tierMode as SavingsRate['tierMode'],
  }));
}

export function toSavingsContributions(plan: SavingsPlanRecord): SavingsContribution[] {
  return plan.contributions.map((c) => ({
    id: c.id,
    amount: Number(c.amount),
    everyMonths: c.everyMonths,
    day: c.day,
    fromDate: isoDay(c.fromDate),
    toDate: day(c.toDate),
    active: c.active,
  }));
}

export function toSavingsMoves(rows: { kind: string; amount: unknown; date: Date }[]): SavingsMove[] {
  return rows
    .filter((row) => CASH_SIGN[row.kind] !== undefined)
    .map((row) => ({ date: isoDay(row.date), amount: CASH_SIGN[row.kind] * Number(row.amount) }));
}

/**
 * O que ficou de cada período gravado, lido das transações dele (no portefólio da conta): nos juros o bruto e o
 * imposto; nos reforços e no fim do prazo, o valor.
 */
export function toStoredPeriods(planId: string, periods: SavingsPeriodRecord[]): StoredSavingsPeriod[] {
  return periods
    .filter((period) => period.kind !== 'penalty')
    .map((period) => {
      const own = period.transactions.filter((tx) => tx.portfolioId === planId);
      const sum = (role: string) => round2(own.filter((tx) => tx.externalType === role).reduce((s, tx) => s + Number(tx.amount), 0));
      const gross = period.kind === 'interest' ? sum(SAVINGS_GROSS) : sum(period.kind === 'contribution' ? SAVINGS_CONTRIBUTION : SAVINGS_MATURITY);
      return {
        key: period.key,
        status: period.status as StoredSavingsPeriod['status'],
        gross,
        tax: period.kind === 'interest' ? sum(SAVINGS_TAX) : 0,
        fee: period.kind === 'interest' ? sum(SAVINGS_FEE) : 0,
      };
    });
}

/** O calendário da conta até hoje e a projeção, com o que já está gravado. */
export function planSchedule(
  plan: SavingsPlanRecord,
  moves: { kind: string; amount: unknown; date: Date }[],
  periods: SavingsPeriodRecord[],
  today: string,
  override?: { terms: SavingsTerms; rates: SavingsRate[]; contributions: SavingsContribution[] },
) {
  return buildSavingsSchedule({
    terms: override?.terms ?? toSavingsTerms(plan),
    rates: override?.rates ?? toSavingsRates(plan),
    contributions: override?.contributions ?? toSavingsContributions(plan),
    moves: toSavingsMoves(moves),
    stored: toStoredPeriods(plan.portfolioId, periods),
    today,
  });
}
