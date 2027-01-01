import type { SavingsPeriodRecord, SavingsPlanRecord } from '../../repositories/prisma/prisma-personal-savings-repository';
import { confirmedInterestRows, planSavingsChanges, savingsRows } from './syncSavingsPlan';
import type { SavingsEvent } from './savingsSchedule';

const plan = (over: Partial<SavingsPlanRecord> = {}) =>
  ({
    portfolioId: 'p1',
    currencyId: 'eur',
    bankAccountId: 'acc',
    payoutTarget: 'out',
    payoutPortfolioId: null,
    maturityTarget: 'stay',
    maturityPortfolioId: null,
    contributions: [{ id: 'c1', bankAccountId: 'acc2' }],
    ...over,
  }) as unknown as SavingsPlanRecord;

const interest = (over: Partial<SavingsEvent> = {}): SavingsEvent => ({
  key: 'interest:2026-06-30',
  kind: 'interest',
  date: '2026-06-30',
  startDate: '2026-01-01',
  gross: 25,
  tax: 7,
  ratePct: 0.5,
  capitalized: false,
  effectiveGross: 25,
  effectiveTax: 7,
  before: false,
  future: false,
  ...over,
});

const stored = (over: Partial<SavingsPeriodRecord> = {}) =>
  ({
    id: 'per1',
    key: 'interest:2026-06-30',
    kind: 'interest',
    status: 'auto',
    computedGross: 25,
    computedTax: 7,
    ratePct: 0.5,
    transactions: [],
    ...over,
  }) as unknown as SavingsPeriodRecord;

describe('syncSavingsPlan', () => {
  it('records the gross, the tax and the payout of interest that is not capitalized', () => {
    const rows = savingsRows(plan(), interest(), 'cash');
    expect(rows.map((r) => [r.kind, r.amount, r.externalType])).toEqual([
      ['interest', 25, 'savings_gross'],
      ['tax', 7, 'savings_tax'],
      ['withdrawal', 18, 'savings_payout'],
    ]);
  });

  it('pays out to another portfolio as a transfer on both sides', () => {
    const rows = savingsRows(plan({ payoutTarget: 'portfolio', payoutPortfolioId: 'p2' }), interest(), 'cash');
    expect(rows.slice(2).map((r) => [r.portfolioId, r.kind, r.amount])).toEqual([
      ['p1', 'transfer_out', 18],
      ['p2', 'transfer_in', 18],
    ]);
  });

  it('keeps capitalized interest in the account', () => {
    expect(savingsRows(plan(), interest({ capitalized: true }), 'cash').map((r) => r.kind)).toEqual(['interest', 'tax']);
  });

  it('uses the account of the scheduled top-up', () => {
    const event = interest({ key: 'contribution:c1:2026-02-05', kind: 'contribution', gross: 50, tax: 0 });
    expect(savingsRows(plan(), event, 'cash')[0]).toMatchObject({ kind: 'deposit', amount: 50, bankAccountId: 'acc2' });
  });

  it('creates new periods and leaves the future and what is before generateFrom alone', () => {
    const { writes } = planSavingsChanges(
      plan(),
      [interest(), interest({ key: 'interest:2026-12-27', date: '2026-12-27', future: true }), interest({ key: 'interest:2025-12-01', before: true })],
      [],
      'cash',
    );
    expect(writes.map((w) => [w.key, w.transactions?.length])).toEqual([['interest:2026-06-30', 3]]);
  });

  it('does not touch an unchanged period and only updates the computed value of a corrected one', () => {
    const rows = savingsRows(plan(), interest(), 'cash').map((r) => ({ ...r, id: 'x' }));
    const unchanged = planSavingsChanges(plan(), [interest()], [stored({ transactions: rows as never })], 'cash');
    expect(unchanged.writes).toEqual([]);
    const corrected = planSavingsChanges(plan(), [interest({ gross: 26, tax: 7.28 })], [stored({ status: 'edited' })], 'cash');
    expect(corrected.writes[0]).toMatchObject({ computedGross: 26, transactions: null });
  });

  it('removes automatic periods the engine no longer gives, but keeps corrected ones', () => {
    const { removeIds } = planSavingsChanges(
      plan(),
      [],
      [stored({ id: 'a' }), stored({ id: 'b', key: 'interest:2026-07-31', status: 'edited' }), stored({ id: 'c', key: 'penalty:t1', kind: 'penalty' })],
      'cash',
    );
    expect(removeIds).toEqual(['a']);
  });

  it('proposes interest without transactions when the account asks for confirmation', () => {
    const { writes } = planSavingsChanges(plan({ confirmPayments: true }), [interest()], [], 'cash');
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ status: 'proposed', transactions: null, computedGross: 25 });
  });

  it('keeps a proposed period proposed and records it once confirmation is turned off', () => {
    const proposed = stored({ status: 'proposed' });
    expect(planSavingsChanges(plan({ confirmPayments: true }), [interest()], [proposed], 'cash').writes).toEqual([]);
    const { writes } = planSavingsChanges(plan({ confirmPayments: false }), [interest()], [proposed], 'cash');
    expect(writes[0].status).toBe('auto');
    expect(writes[0].transactions?.map((r) => r.kind)).toEqual(['interest', 'tax', 'withdrawal']);
  });

  it('keeps a confirmed period when the engine no longer gives it', () => {
    const { removeIds } = planSavingsChanges(plan(), [], [stored({ status: 'confirmed' })], 'cash');
    expect(removeIds).toEqual([]);
  });

  it('records what was received: gross, tax, fee and the net payout', () => {
    const rows = confirmedInterestRows(plan(), interest(), { gross: 30, tax: 8.4, fee: 1.5 }, 'cash');
    expect(rows.map((r) => [r.kind, r.amount, r.externalType])).toEqual([
      ['interest', 30, 'savings_gross'],
      ['tax', 8.4, 'savings_tax'],
      ['fee', 1.5, 'savings_fee'],
      ['withdrawal', 20.1, 'savings_payout'],
    ]);
  });

  it('records received interest without tax and keeps capitalized interest in the account', () => {
    const rows = confirmedInterestRows(plan(), interest({ capitalized: true }), { gross: 30, tax: 0, fee: 0 }, 'cash');
    expect(rows.map((r) => [r.kind, r.amount])).toEqual([['interest', 30]]);
  });
});
