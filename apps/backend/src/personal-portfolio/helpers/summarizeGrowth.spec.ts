import { growthWindow, summarizeGrowth } from './summarizeGrowth';

const points = [
  { date: '2025-12-30', total: 0, invested: 0, twrPct: 0 },
  { date: '2025-12-31', total: 100, invested: 100, twrPct: 0 },
  { date: '2026-01-31', total: 110, invested: 100, twrPct: 10 },
  // Um depósito de 50 não é crescimento
  { date: '2026-02-28', total: 165, invested: 150, twrPct: 10 },
  { date: '2026-03-31', total: 181.5, invested: 150, twrPct: 21 },
];

describe('summarizeGrowth', () => {
  it('desde o início: o último ponto contra o primeiro', () => {
    const window = growthWindow(points, null)!;
    expect(window.gain).toBe(31.5);
    expect(window.flows).toBe(150);
    expect(window.twrPct).toBe(21);
  });

  it('numa janela encadeia a TWR e desconta o dinheiro que entrou', () => {
    const window = growthWindow(points, '2026-02-01')!;
    expect(window.from).toBe('2026-01-31');
    expect(window.startValue).toBe(110);
    expect(window.flows).toBe(50);
    expect(window.gain).toBe(21.5);
    expect(window.twrPct).toBe(10);
  });

  it('este ano e o último mês a partir de hoje', () => {
    const growth = summarizeGrowth(points, new Date('2026-03-31T12:00:00Z'));
    expect(growth.year!.from).toBe('2025-12-31');
    expect(growth.year!.twrPct).toBe(21);
    // A 31 de março o mês começa a 28 de fevereiro: parte do ponto de antes
    expect(growth.month!.from).toBe('2026-01-31');
    expect(growth.month!.gain).toBe(21.5);
  });

  it('sem pontos, nada', () => {
    expect(summarizeGrowth([]).all).toBeNull();
  });
});
