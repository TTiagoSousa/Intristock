import {
  addMonthsIso,
  annualInterest,
  buildSavingsSchedule,
  earlyWithdrawalPenalty,
  type SavingsRate,
  type SavingsTerms,
} from './savingsSchedule';

const terms = (over: Partial<SavingsTerms> = {}): SavingsTerms => ({
  startDate: '2026-01-01',
  termLength: null,
  termUnit: 'months',
  renewal: 'none',
  maxRenewals: null,
  payEvery: 1,
  payUnit: 'months',
  payDay: null,
  capitalize: true,
  capitalizeFrom: null,
  payoutTarget: 'stay',
  dayCount: 'act_360',
  taxPct: 28,
  maturityTarget: 'stay',
  generateFrom: '2026-01-01',
  ...over,
});
const fixed = (ratePct: number, fromDate = '2026-01-01'): SavingsRate => ({
  fromDate,
  kind: 'fixed',
  ratePct,
  spreadPct: 0,
  tiers: null,
  tierMode: 'marginal',
});

describe('savingsSchedule', () => {
  it('adds months on the last day of short months', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsIso('2026-11-15', 3, 1)).toBe('2027-02-01');
  });

  it('pays monthly interest on the daily balance, ACT/360, with the tax withheld', () => {
    const schedule = buildSavingsSchedule({
      terms: terms(),
      rates: [fixed(3.6)],
      contributions: [],
      moves: [{ date: '2026-01-01', amount: 10_000 }],
      stored: [],
      today: '2026-02-01',
    });
    const first = schedule.events.find((e) => e.key === 'interest:2026-02-01')!;
    // 10 000 × 3,6% × 31 / 360 = 31,00
    expect(first.gross).toBe(31);
    expect(first.tax).toBe(8.68);
    expect(first.future).toBe(false);
    expect(schedule.balance).toBe(10_022.32);
  });

  it('counts a deposit from the day it enters', () => {
    const schedule = buildSavingsSchedule({
      terms: terms(),
      rates: [fixed(3.6)],
      contributions: [],
      moves: [{ date: '2026-01-21', amount: 3_600 }],
      stored: [],
      today: '2026-02-01',
    });
    // 3 600 × 3,6% × 11 / 360 = 3,96
    expect(schedule.events[0].gross).toBe(3.96);
  });

  it('applies balance tiers marginally or to the whole balance', () => {
    const rate: SavingsRate = {
      ...fixed(0),
      tiers: [
        { upTo: 10_000, ratePct: 1 },
        { upTo: null, ratePct: 3 },
      ],
    };
    expect(annualInterest(rate, 20_000)).toBe(400);
    expect(annualInterest({ ...rate, tierMode: 'whole' }, 20_000)).toBe(600);
  });

  it('floors a variable rate at zero', () => {
    const rate: SavingsRate = { ...fixed(-0.5), kind: 'variable', spreadPct: 0.2 };
    expect(annualInterest(rate, 1_000)).toBe(0);
  });

  it('pays a term deposit at the end and moves the money out', () => {
    const schedule = buildSavingsSchedule({
      terms: terms({ termLength: 6, payEvery: 0, maturityTarget: 'portfolio' }),
      rates: [fixed(2)],
      contributions: [],
      moves: [{ date: '2026-01-01', amount: 5_000 }],
      stored: [],
      today: '2026-08-01',
    });
    const interest = schedule.events.filter((e) => e.kind === 'interest');
    expect(interest.map((e) => e.date)).toEqual(['2026-07-01']);
    const maturity = schedule.events.find((e) => e.kind === 'maturity')!;
    expect(maturity.gross).toBe(round(5_000 + interest[0].gross - interest[0].tax));
    expect(schedule.status).toBe('matured');
    expect(schedule.balance).toBe(0);
  });

  it('renews a term and keeps paying', () => {
    const schedule = buildSavingsSchedule({
      terms: terms({ termLength: 3, payEvery: 0, renewal: 'same_term' }),
      rates: [fixed(2)],
      contributions: [],
      moves: [{ date: '2026-01-01', amount: 1_000 }],
      stored: [],
      today: '2026-07-15',
    });
    expect(schedule.events.filter((e) => e.kind === 'interest' && !e.future).map((e) => e.date)).toEqual([
      '2026-04-01',
      '2026-07-01',
    ]);
    expect(schedule.termEnd).toBe('2026-10-01');
  });

  it('uses the corrected value and skips a deleted period', () => {
    const base = {
      terms: terms(),
      rates: [fixed(3.6)],
      contributions: [],
      moves: [{ date: '2026-01-01', amount: 10_000 }],
      today: '2026-03-01',
    };
    const edited = buildSavingsSchedule({
      ...base,
      stored: [{ key: 'interest:2026-02-01', status: 'edited', gross: 30, tax: 8.4 }],
    });
    expect(edited.events[0].effectiveGross).toBe(30);
    expect(edited.events[0].gross).toBe(31);
    const skipped = buildSavingsSchedule({
      ...base,
      stored: [{ key: 'interest:2026-02-01', status: 'skipped', gross: 0, tax: 0 }],
    });
    // 10 000 × 3,6% × 28 / 360 = 28,00 (sem os juros de janeiro)
    expect(skipped.events[1].gross).toBe(28);
  });

  it('generates scheduled top-ups and does not record what is before generateFrom', () => {
    const schedule = buildSavingsSchedule({
      terms: terms({ generateFrom: '2026-03-01' }),
      rates: [fixed(0)],
      contributions: [
        { id: 'c1', amount: 100, everyMonths: 1, day: 5, fromDate: '2026-01-01', toDate: null, active: true },
      ],
      moves: [],
      stored: [],
      today: '2026-04-10',
    });
    const done = schedule.events.filter((e) => e.kind === 'contribution' && !e.future);
    expect(done.map((e) => [e.date, e.before])).toEqual([
      ['2026-01-05', true],
      ['2026-02-05', true],
      ['2026-03-05', false],
      ['2026-04-05', false],
    ]);
    expect(schedule.balance).toBe(200);
  });

  it('estimates the early withdrawal penalty', () => {
    const t = terms({ termLength: 12, payEvery: 0 });
    // 1 000 × 3,6% × 100 / 360 = 10
    expect(
      earlyWithdrawalPenalty({ terms: t, rates: [fixed(3.6)], penalty: 'all_interest', penaltyValue: null, date: '2026-04-11', amount: 1_000 }),
    ).toBe(10);
    expect(
      earlyWithdrawalPenalty({ terms: t, rates: [fixed(3.6)], penalty: 'pct_interest', penaltyValue: 50, date: '2026-04-11', amount: 1_000 }),
    ).toBe(5);
    expect(
      earlyWithdrawalPenalty({ terms: t, rates: [fixed(3.6)], penalty: 'lower_rate', penaltyValue: 0.9, date: '2026-04-11', amount: 1_000 }),
    ).toBe(7.5);
    expect(
      earlyWithdrawalPenalty({ terms: t, rates: [fixed(3.6)], penalty: 'all_interest', penaltyValue: null, date: '2027-01-02', amount: 1_000 }),
    ).toBe(0);
  });

  // A Poupança Aforro do Millennium: 180 dias, renova até 29 vezes, 0,50% no 1.º semestre e 0,75% no 2.º
  const aforro = (over: Partial<SavingsTerms> = {}) =>
    terms({
      termLength: 180,
      termUnit: 'days',
      renewal: 'same_term',
      maxRenewals: 29,
      payEvery: 0,
      capitalize: false,
      payoutTarget: 'out',
      ...over,
    });
  const aforroRates = [fixed(0.5), fixed(0.75, '2026-06-30')];

  it('counts a 180-day term in days and pays at the end of each one', () => {
    const schedule = buildSavingsSchedule({
      terms: aforro(),
      rates: aforroRates,
      contributions: [],
      moves: [{ date: '2026-01-01', amount: 10_000 }],
      stored: [],
      today: '2026-12-31',
    });
    const paid = schedule.events.filter((e) => e.kind === 'interest' && !e.future);
    expect(paid.map((e) => e.date)).toEqual(['2026-06-30', '2026-12-27']);
    // 10 000 × 0,50% × 180 / 360 = 25,00; sem capitalização o saldo não muda
    expect(paid[0].gross).toBe(25);
    expect(paid[0].tax).toBe(7);
    expect(paid[0].capitalized).toBe(false);
    expect(paid[1].gross).toBe(37.5);
    expect(schedule.balance).toBe(10_000);
    expect(schedule.termEnd).toBe('2027-06-25');
  });

  it('stops renewing after the last allowed renewal', () => {
    const schedule = buildSavingsSchedule({
      terms: aforro({ maxRenewals: 1, maturityTarget: 'out' }),
      rates: aforroRates,
      contributions: [],
      moves: [{ date: '2026-01-01', amount: 10_000 }],
      stored: [],
      today: '2027-03-01',
    });
    expect(schedule.events.filter((e) => e.kind === 'interest').map((e) => e.date)).toEqual(['2026-06-30', '2026-12-27']);
    expect(schedule.events.find((e) => e.kind === 'maturity')?.date).toBe('2026-12-27');
    expect(schedule.status).toBe('matured');
    expect(schedule.balance).toBe(0);
  });

  it('capitalizes only the interest paid from the day it was asked', () => {
    const schedule = buildSavingsSchedule({
      terms: aforro({ capitalize: true, capitalizeFrom: '2026-07-01' }),
      rates: [fixed(0.5)],
      contributions: [],
      moves: [{ date: '2026-01-01', amount: 10_000 }],
      stored: [],
      today: '2026-12-31',
    });
    const paid = schedule.events.filter((e) => e.kind === 'interest' && !e.future);
    expect(paid.map((e) => e.capitalized)).toEqual([false, true]);
    // O 2.º semestre rende sobre 10 000 (o 1.º saiu) e fica: 25 − 7 = 18
    expect(schedule.balance).toBe(10_018);
  });

  it('only loses the interest of the current pay period on an early withdrawal', () => {
    const t = aforro({ payEvery: 90, payUnit: 'days' });
    // pago a 2026-04-01 (dia 90); de lá até 2026-04-11 são 10 dias: 1 000 × 0,5% × 10 / 360 = 0,14
    expect(
      earlyWithdrawalPenalty({ terms: t, rates: [fixed(0.5)], penalty: 'all_interest', penaltyValue: null, date: '2026-04-11', amount: 1_000 }),
    ).toBe(0.14);
  });
});

const round = (value: number) => Math.round(value * 100) / 100;
