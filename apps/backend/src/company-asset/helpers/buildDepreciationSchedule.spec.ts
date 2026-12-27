import { buildDepreciationSchedule } from './buildDepreciationSchedule';

const asset = (
  overrides: Partial<Parameters<typeof buildDepreciationSchedule>[0]> = {},
) => ({
  acquisitionValue: 1200,
  acquisitionDate: new Date('2024-04-15T00:00:00Z'),
  depreciationRate: 25,
  residualValue: null,
  disposedAt: null,
  ...overrides,
});

const today = new Date('2025-06-01T00:00:00Z');

describe('buildDepreciationSchedule', () => {
  it('quotas constantes, por duodécimos no ano da compra, até chegar ao fim', () => {
    // 1200 a 25% = 300 por ano; comprado em abril: 9 meses em 2024 (225)
    const schedule = buildDepreciationSchedule(asset(), today);
    expect(schedule.annualCharge).toBe(300);
    expect(
      schedule.rows.map((row) => [
        row.year,
        row.months,
        row.charge,
        row.accumulated,
        row.closing,
      ]),
    ).toEqual([
      [2024, 9, 225, 225, 975],
      [2025, 12, 300, 525, 675],
      [2026, 12, 300, 825, 375],
      [2027, 12, 300, 1125, 75],
      [2028, 12, 75, 1200, 0],
    ]);
    expect(schedule.rows[0].opening).toBe(1200);
    expect(schedule.rows.map((row) => row.projected)).toEqual([
      false,
      true,
      true,
      true,
      true,
    ]);
  });

  it('para no valor residual', () => {
    const schedule = buildDepreciationSchedule(
      asset({ residualValue: 200 }),
      today,
    );
    expect(schedule.depreciable).toBe(1000);
    const last = schedule.rows[schedule.rows.length - 1];
    expect(last.accumulated).toBe(1000);
    expect(last.closing).toBe(200);
  });

  it('para na saída: o mês do abate já não conta', () => {
    const schedule = buildDepreciationSchedule(
      asset({ disposedAt: new Date('2025-07-10T00:00:00Z') }),
      today,
    );
    expect(
      schedule.rows.map((row) => [row.year, row.months, row.charge]),
    ).toEqual([
      [2024, 9, 225],
      [2025, 6, 150],
    ]);
  });

  it('sem taxa ou sem nada a amortizar, não há mapa', () => {
    expect(
      buildDepreciationSchedule(asset({ depreciationRate: 0 }), today).rows,
    ).toEqual([]);
    expect(
      buildDepreciationSchedule(asset({ residualValue: 1200 }), today).rows,
    ).toEqual([]);
  });

  it('aceita os Decimal do Prisma (em string)', () => {
    const schedule = buildDepreciationSchedule(
      asset({
        acquisitionValue: '1000.00',
        depreciationRate: '20.00',
        residualValue: '0',
        acquisitionDate: new Date('2025-01-01T00:00:00Z'),
      }),
      today,
    );
    expect(schedule.rows).toHaveLength(5);
    expect(schedule.rows[0].charge).toBe(200);
  });
});
