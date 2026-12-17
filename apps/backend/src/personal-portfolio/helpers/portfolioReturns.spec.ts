import { computeReturns, ReturnStep } from './portfolioReturns';

const DAY = 86_400_000;
const YEAR = 365.25 * DAY;
const T0 = Date.UTC(2025, 0, 1);

const step = (start: number, end: number, value: number, flow = 0): ReturnStep => ({ start, end, value, flow });

describe('computeReturns', () => {
  it('sem pontos, nada', () => {
    expect(computeReturns([], true)).toEqual({ points: [], xirrPct: null, days: 0 });
  });

  it('desde sempre: mete 100, um ano depois vale 110 → 10 % em todas', () => {
    const result = computeReturns([step(T0, T0 + YEAR, 110, 100)], true);
    expect(result.points).toEqual([{ invested: 100, gain: 10, simplePct: 10, twrPct: 10, mwrPct: 10 }]);
    expect(result.xirrPct).toBeCloseTo(10, 2);
    expect(result.days).toBe(365);
  });

  it('TWR encadeia os períodos; Dietz pesa o tempo de cada entrada; XIRR resolve a TIR', () => {
    // Meio ano: mete 100, rende 10 % → 110. Meio ano: mete mais 100 (210), rende 10 % → 231
    const half = YEAR / 2;
    const result = computeReturns([step(T0, T0 + half, 110, 100), step(T0 + half, T0 + YEAR, 231, 100)], true);
    expect(result.points[0]).toEqual({ invested: 100, gain: 10, simplePct: 10, twrPct: 10, mwrPct: 10 });
    // TWR 1,1 × 1,1 − 1 = 21 %; simples 31 / 200; Dietz 31 / (100 + 100 × ½)
    expect(result.points[1]).toEqual({ invested: 200, gain: 31, simplePct: 15.5, twrPct: 21, mwrPct: 20.67 });
    // 100 (1 + r) + 100 (1 + r)^½ = 231 → (1 + r)^½ = 1,1 → r = 21 %
    expect(result.xirrPct).toBeCloseTo(21, 2);
  });

  it('um levantamento não é perda: o TWR só vê o que rendeu', () => {
    // Mete 100, +20 % → 120; tira 60 (fica 60), +10 % → 66
    const result = computeReturns([step(T0, T0 + 30 * DAY, 120, 100), step(T0 + 30 * DAY, T0 + 60 * DAY, 66, -60)], true);
    const last = result.points[1];
    expect(last.twrPct).toBe(32);
    expect(last.invested).toBe(40);
    expect(last.gain).toBe(26);
    expect(last.simplePct).toBe(65);
  });

  it('noutros períodos o primeiro ponto é a base e fica a 0 %', () => {
    const result = computeReturns([step(T0 - DAY, T0, 1000), step(T0, T0 + YEAR, 1100)], false);
    expect(result.points).toEqual([
      { invested: 1000, gain: 0, simplePct: 0, twrPct: 0, mwrPct: 0 },
      { invested: 1000, gain: 100, simplePct: 10, twrPct: 10, mwrPct: 10 },
    ]);
    // −1000 no início, +1100 um ano depois
    expect(result.xirrPct).toBeCloseTo(10, 2);
    expect(result.days).toBe(365);
  });

  it('uma entrada a meio pesa metade no Dietz e o TWR não a conta como ganho', () => {
    // Base 1000; a meio do período entra 1000; no fim vale 2100
    const half = YEAR / 2;
    const result = computeReturns([step(T0 - DAY, T0, 1000), step(T0, T0 + half, 1000), step(T0 + half, T0 + YEAR, 2100, 1000)], false);
    const last = result.points[2];
    expect(last.invested).toBe(2000);
    expect(last.gain).toBe(100);
    expect(last.simplePct).toBe(5);
    // 100 / (1000 + 1000 × ½)
    expect(last.mwrPct).toBe(6.67);
    // 1 × 2100 / 2000
    expect(last.twrPct).toBe(5);
  });

  it('uma perda dá taxas negativas', () => {
    const result = computeReturns([step(T0, T0 + YEAR, 50, 100)], true);
    expect(result.points[0]).toMatchObject({ gain: -50, simplePct: -50, twrPct: -50, mwrPct: -50 });
    expect(result.xirrPct).toBeCloseTo(-50, 2);
  });

  it('sem base que sirva para dividir, as percentagens ficam nulas (e o TWR não mexe)', () => {
    const result = computeReturns([step(T0, T0 + DAY, 0, 0), step(T0 + DAY, T0 + 2 * DAY, 0.5, 0.5)], true);
    expect(result.points[0]).toEqual({ invested: 0, gain: 0, simplePct: null, twrPct: 0, mwrPct: null });
    expect(result.points[1]).toMatchObject({ invested: 0.5, simplePct: null, twrPct: 0, mwrPct: null });
  });

  it('a XIRR fica nula com menos de um dia ou sem fluxos dos dois lados', () => {
    expect(computeReturns([step(T0, T0 + 3_600_000, 101, 100)], true).xirrPct).toBeNull();
    // Tudo perdido: só há o que se meteu, o valor final é 0
    expect(computeReturns([step(T0, T0 + YEAR, 0, 100)], true).xirrPct).toBeNull();
  });
});
