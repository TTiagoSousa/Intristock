import { listRecurringPaymentsDue } from './listRecurringPaymentsDue';
import { planRecurringByMonth, PlannedRecurring } from './planRecurringByMonth';
import { recurringPeriodDate } from './recurringPeriodDate';
import { recurringPaymentMaps } from './recurringPaymentMaps';

const day = (value: string) => new Date(`${value}T00:00:00Z`);

const rec = (overrides: Partial<PlannedRecurring> = {}): PlannedRecurring => ({
  id: 'r1',
  status: 'active',
  intervalMonths: 1,
  dayOfMonth: 31,
  startDate: day('2026-01-15'),
  endDate: null,
  paymentType: 'pay',
  amount: 100,
  supplierId: 's1',
  supplierGroupId: 'g1',
  currencyId: 'eur',
  currencyRate: 0.9,
  ...overrides,
});

describe('recurringPeriodDate', () => {
  it('o dia do mês, o último nos meses curtos, de N em N meses desde o início', () => {
    expect(recurringPeriodDate(rec(), '2026-02')).toEqual(day('2026-02-28'));
    expect(recurringPeriodDate(rec(), '2026-01')).toEqual(day('2026-01-31'));
    expect(recurringPeriodDate(rec({ intervalMonths: 3 }), '2026-04')).toEqual(
      day('2026-04-30'),
    );
    expect(
      recurringPeriodDate(rec({ intervalMonths: 3 }), '2026-03'),
    ).toBeNull();
    expect(recurringPeriodDate(rec(), '2025-12')).toBeNull();
    expect(recurringPeriodDate(rec(), '2026-13')).toBeNull();
  });

  it('não antes do início nem depois do fim', () => {
    expect(recurringPeriodDate(rec({ dayOfMonth: 10 }), '2026-01')).toBeNull();
    expect(
      recurringPeriodDate(rec({ endDate: day('2026-03-15') }), '2026-03'),
    ).toBeNull();
    expect(
      recurringPeriodDate(rec({ endDate: day('2026-03-31') }), '2026-03'),
    ).toEqual(day('2026-03-31'));
  });
});

describe('listRecurringPaymentsDue', () => {
  it('os períodos por pagar entre as datas, sem os pagos, com o rascunho de cada um', () => {
    const { paid, drafts } = recurringPaymentMaps([
      {
        id: 'p1',
        recurringId: 'r1',
        recurringPeriod: '2026-04',
        status: 'completed',
      },
      {
        id: 'p2',
        recurringId: 'r1',
        recurringPeriod: '2026-05',
        status: 'draft',
      },
    ]);
    const due = listRecurringPaymentsDue(
      [rec(), rec({ id: 'r2', status: 'paused' })],
      paid,
      drafts,
      day('2026-04-01'),
      day('2026-07-31'),
      day('2026-06-15'),
    );
    expect(
      due.map((entry) => [
        entry.period,
        entry.date,
        entry.overdue,
        entry.draftPaymentId,
      ]),
    ).toEqual([
      ['2026-05', '2026-05-31', true, 'p2'],
      ['2026-06', '2026-06-30', false, null],
      ['2026-07', '2026-07-31', false, null],
    ]);
  });
});

describe('planRecurringByMonth', () => {
  const options = { companyCurrencyId: 'eur', companyRate: 0.9 };

  it('só os a pagar, na moeda da empresa, por mês', () => {
    const months = planRecurringByMonth(
      [
        rec(),
        rec({ id: 'r2', paymentType: 'receive' }),
        rec({ id: 'r3', currencyId: 'usd', currencyRate: 1, amount: 10 }),
      ],
      new Set(['r1|2026-06']),
      new Map(),
      day('2026-06-01'),
      day('2026-07-31'),
      day('2026-06-15'),
      options,
    );
    expect(months.get('2026-06')).toEqual({ amount: 9, count: 1 });
    expect(months.get('2026-07')).toEqual({ amount: 109, count: 2 });
  });

  it('com rascunhos no gráfico, o período em rascunho não conta duas vezes; e os filtros', () => {
    const drafts = new Map([['r1|2026-06', 'p1']]);
    const run = (extra: object) =>
      planRecurringByMonth(
        [rec()],
        new Set(),
        drafts,
        day('2026-06-01'),
        day('2026-06-30'),
        day('2026-06-15'),
        {
          ...options,
          ...extra,
        },
      );
    expect(run({}).get('2026-06')).toEqual({ amount: 100, count: 1 });
    expect(run({ includeDrafts: true }).get('2026-06')).toBeUndefined();
    expect(run({ supplierId: 's2' }).size).toBe(0);
    expect(run({ supplierGroupId: 'g1' }).get('2026-06')).toEqual({
      amount: 100,
      count: 1,
    });
  });
});
