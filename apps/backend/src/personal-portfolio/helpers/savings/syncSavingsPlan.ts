import { isoDay } from 'src/utils/dates';
import type { PortfolioTransactionData } from '../../repositories/personal-portfolio-repository';
import type {
  PrismaPersonalSavingsRepository,
  SavingsPeriodRecord,
  SavingsPeriodWrite,
  SavingsPlanRecord,
} from '../../repositories/prisma/prisma-personal-savings-repository';
import {
  planSchedule,
  SAVINGS_CONTRIBUTION,
  SAVINGS_FEE,
  SAVINGS_GROSS,
  SAVINGS_MATURITY,
  SAVINGS_MATURITY_IN,
  SAVINGS_PAYOUT,
  SAVINGS_PAYOUT_IN,
  SAVINGS_TAX,
} from './planSchedule';
import { round2, type SavingsEvent } from './savingsSchedule';

type Row = Omit<PortfolioTransactionData, 'savingsPeriodId'>;

/**
 * As transações de um acontecimento do motor: nos juros o bruto (`interest`), a retenção (`tax`) e, sem
 * capitalização, o líquido a sair (para outro portefólio ou para fora); num reforço o depósito; no fim do prazo o
 * saldo a sair. Cada uma leva o papel no `externalType`.
 */
export function savingsRows(plan: SavingsPlanRecord, event: SavingsEvent, cashAssetId: string): Row[] {
  const date = new Date(`${event.date}T00:00:00.000Z`);
  const row = (portfolioId: string, kind: string, amount: number, externalType: string, bankAccountId = plan.bankAccountId): Row => ({
    portfolioId,
    assetId: cashAssetId,
    kind,
    date,
    quantity: amount,
    price: null,
    amount,
    currencyId: plan.currencyId,
    bankAccountId,
    notes: null,
    externalType,
    externalAt: null,
  });
  const own = plan.portfolioId;
  // Sai para outro portefólio (uma transferência dos dois lados) ou para fora (um levantamento)
  const out = (amount: number, target: string, targetId: string | null, role: string, roleIn: string): Row[] =>
    target === 'portfolio' && targetId && targetId !== own
      ? [row(own, 'transfer_out', amount, role), row(targetId, 'transfer_in', amount, roleIn, null)]
      : [row(own, 'withdrawal', amount, role)];

  if (event.kind === 'contribution') {
    const contributionId = event.key.split(':')[1];
    const contribution = plan.contributions.find((c) => c.id === contributionId);
    return [row(own, 'deposit', event.gross, SAVINGS_CONTRIBUTION, contribution?.bankAccountId ?? plan.bankAccountId)];
  }
  if (event.kind === 'maturity')
    return event.gross > 0 ? out(event.gross, plan.maturityTarget, plan.maturityPortfolioId, SAVINGS_MATURITY, SAVINGS_MATURITY_IN) : [];

  const rows = [row(own, 'interest', event.gross, SAVINGS_GROSS)];
  if (event.tax > 0) rows.push(row(own, 'tax', event.tax, SAVINGS_TAX));
  const net = round2(event.gross - event.tax);
  if (!event.capitalized && net > 0) rows.push(...out(net, plan.payoutTarget, plan.payoutPortfolioId, SAVINGS_PAYOUT, SAVINGS_PAYOUT_IN));
  return rows;
}

/**
 * As linhas de um recebimento de juros confirmado: o bruto, a retenção e as despesas que a pessoa disse, e, sem
 * capitalização, o líquido (bruto − retenção − despesas) a sair como as regras mandam.
 */
export function confirmedInterestRows(
  plan: SavingsPlanRecord,
  event: SavingsEvent,
  received: { gross: number; tax: number; fee: number },
  cashAssetId: string,
): Row[] {
  const rows = savingsRows(plan, { ...event, gross: received.gross, tax: received.tax, capitalized: true }, cashAssetId);
  const [gross] = rows;
  if (received.fee > 0) rows.push({ ...gross, kind: 'fee', quantity: received.fee, amount: received.fee, externalType: SAVINGS_FEE });
  const net = round2(received.gross - received.tax - received.fee);
  if (!event.capitalized && net > 0) {
    // O mesmo destino do líquido que o motor usa (outro portefólio ou para fora)
    const payout = savingsRows(plan, { ...event, gross: net, tax: 0, capitalized: false }, cashAssetId).slice(1);
    rows.push(...payout);
  }
  return rows;
}

// O que identifica as linhas de um período, para saber se mudou
const fingerprint = (rows: { portfolioId: string; kind: string; amount: unknown; externalType?: string | null; date: Date }[]) =>
  rows
    .map((r) => `${r.portfolioId}|${r.kind}|${round2(Number(r.amount))}|${r.externalType}|${isoDay(r.date)}`)
    .sort()
    .join(';');

const sameNumber = (a: unknown, b: number | null) => (a === null || a === undefined ? b === null : b !== null && round2(Number(a)) === round2(b));

/**
 * O que a conta tem de gravar para ficar em dia (puro, para o `dryRun` também): os acontecimentos até hoje que já se
 * gravam (do `generateFrom` em diante) entram ou atualizam-se — os automáticos com as transações, os corrigidos e os
 * apagados só no calculado — e os automáticos que o motor já não dá saem. Os corrigidos que deixam de existir ficam.
 */
export function planSavingsChanges(
  plan: SavingsPlanRecord,
  events: SavingsEvent[],
  periods: SavingsPeriodRecord[],
  cashAssetId: string,
) {
  const byKey = new Map(periods.map((period) => [period.key, period]));
  const due = events.filter((event) => !event.before && !event.future);
  const dueKeys = new Set(due.map((event) => event.key));
  const writes: SavingsPeriodWrite[] = [];
  const removeIds: string[] = [];

  for (const event of due) {
    const stored = byKey.get(event.key);
    const rows = savingsRows(plan, event, cashAssetId);
    const computedChanged =
      !stored ||
      !sameNumber(stored.computedGross, event.gross) ||
      !sameNumber(stored.computedTax, event.tax) ||
      !sameNumber(stored.ratePct, event.ratePct);
    const write = (transactions: Row[] | null, status?: string): SavingsPeriodWrite => ({
      ...(status ? { status } : {}),
      kind: event.kind,
      key: event.key,
      startDate: event.startDate ? new Date(`${event.startDate}T00:00:00.000Z`) : null,
      date: new Date(`${event.date}T00:00:00.000Z`),
      computedGross: event.gross,
      computedTax: event.tax,
      ratePct: event.ratePct,
      transactions,
    });
    // Com confirmação, os juros ficam propostos (sem transações) até a pessoa dizer o que recebeu
    const asks = plan.confirmPayments && event.kind === 'interest';
    if (!stored) {
      if (event.gross > 0) writes.push(asks ? write(null, 'proposed') : write(rows));
    } else if (stored.status === 'proposed') {
      if (event.gross <= 0) removeIds.push(stored.id);
      else if (!asks) writes.push(write(rows, 'auto'));
      else if (computedChanged) writes.push(write(null));
    } else if (stored.status === 'auto') {
      if (event.gross <= 0) removeIds.push(stored.id);
      else if (computedChanged || fingerprint(stored.transactions) !== fingerprint(rows)) writes.push(write(rows));
    } else if (computedChanged) writes.push(write(null));
  }
  for (const period of periods)
    if (period.kind !== 'penalty' && !dueKeys.has(period.key) && period.status !== 'edited' && period.status !== 'confirmed')
      removeIds.push(period.id);
  return { writes, removeIds };
}

/** Põe a conta em dia até `today`: o calendário do motor e as transações dele. */
export async function syncSavingsPlan(
  plan: SavingsPlanRecord,
  cashAssetId: string,
  repository: PrismaPersonalSavingsRepository,
  today = isoDay(new Date()),
) {
  const [moves, periods] = await Promise.all([repository.findMoves(plan.portfolioId, plan.currencyId), repository.findPeriods(plan.portfolioId)]);
  const schedule = planSchedule(plan, moves, periods, today);
  const { writes, removeIds } = planSavingsChanges(plan, schedule.events, periods, cashAssetId);
  await repository.applyPeriods(plan.portfolioId, writes, removeIds, new Date());
  return { written: writes.length, removed: removeIds.length };
}
