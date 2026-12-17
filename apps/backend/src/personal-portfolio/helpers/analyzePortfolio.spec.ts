import { drawdowns, exposure, periodReturns } from './analyzePortfolio';

const point = (date: string, total: number, twrPct: number) => ({
  date,
  total,
  invested: total ? 100 : 0,
  twrPct,
});

describe('periodReturns', () => {
  it('encadeia a TWR por mês e por ano, a partir do primeiro mês com dinheiro', () => {
    const points = [
      point('2025-12-31', 0, 0),
      point('2026-01-15', 100, 0),
      point('2026-01-31', 110, 10),
      point('2026-02-28', 99, -1),
    ];
    const { months, years } = periodReturns(points);
    expect(months).toEqual([
      { period: '2026-01', pct: 10 },
      { period: '2026-02', pct: -10 },
    ]);
    expect(years).toEqual([{ period: '2026', pct: -1 }]);
  });
});

describe('drawdowns', () => {
  it('a maior queda, o fundo e quando voltou ao máximo', () => {
    const points = [
      point('2026-01-01', 100, 0),
      point('2026-01-02', 120, 20),
      point('2026-01-03', 90, -10),
      point('2026-01-04', 108, 8),
      point('2026-01-05', 125, 25),
    ];
    const result = drawdowns(points);
    expect(result.max).toMatchObject({
      pct: -25,
      peakDate: '2026-01-02',
      troughDate: '2026-01-03',
      recoveredDate: '2026-01-05',
    });
    expect(result.max!.recoveryDays).toBe(2);
    expect(result.current).toBe(0);
  });

  it('ainda abaixo do máximo: sem data de recuperação', () => {
    const result = drawdowns([
      point('2026-01-01', 100, 0),
      point('2026-01-02', 80, -20),
    ]);
    expect(result.max).toMatchObject({
      pct: -20,
      recoveredDate: null,
      recoveryDays: null,
    });
    expect(result.current).toBe(-20);
  });
});

describe('exposure', () => {
  it('agrupa por moeda, país e categoria, e junta o mesmo ativo', () => {
    const result = exposure([
      {
        id: 'a',
        name: 'Apple',
        ticker: 'AAPL',
        category: 'securities',
        country: 'US',
        currency: 'USD',
        value: 30,
      },
      {
        id: 'a',
        name: 'Apple',
        ticker: 'AAPL',
        category: 'securities',
        country: 'US',
        currency: 'USD',
        value: 20,
      },
      {
        id: 'btc',
        name: 'Bitcoin',
        ticker: 'BTC',
        category: 'crypto',
        country: null,
        currency: 'USD',
        value: 25,
      },
      {
        id: 'eur',
        name: 'Euro',
        ticker: 'EUR',
        category: 'cash',
        country: null,
        currency: 'EUR',
        value: 25,
      },
      {
        id: 'x',
        name: 'Negativo',
        ticker: null,
        category: 'cash',
        country: null,
        currency: 'GBP',
        value: -5,
      },
    ]);
    expect(result.total).toBe(100);
    expect(result.byCurrency).toEqual([
      { key: 'USD', value: 75, pct: 75 },
      { key: 'EUR', value: 25, pct: 25 },
    ]);
    expect(result.byCountry.map((row) => row.key)).toEqual([
      'US',
      'crypto',
      'cash',
    ]);
    expect(result.holdings[0]).toMatchObject({ id: 'a', value: 50, pct: 50 });
  });
});
