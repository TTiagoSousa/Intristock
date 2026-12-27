import { replayStockMovementsFifo } from './replayStockMovementsFifo';
import { stockOutflowUnitCost } from './stockOutflowUnitCost';

let seq = 0;
const row = (
  type: string,
  quantity: number,
  unitCost: number | null,
  day: string,
) => ({
  id: `m${(seq += 1)}`,
  type,
  quantity,
  unitCost,
  occurredAt: new Date(`${day}T00:00:00Z`),
  createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, seq)),
});

describe('replayStockMovementsFifo', () => {
  it('as saídas gastam as camadas mais antigas primeiro', () => {
    // 10 a 2 €, 10 a 4 €, saem 12 → ficam 8 a 4 €
    const position = replayStockMovementsFifo([
      row('in', 10, 2, '2026-01-01'),
      row('in', 10, 4, '2026-01-02'),
      row('out', 12, null, '2026-01-03'),
    ]);
    expect(position.quantity).toBe(8);
    expect(position.value).toBe(32);
    expect(position.averageUnitCost).toBe(4);
    expect(position.layers).toEqual([{ quantity: 8, unitCost: 4 }]);
  });

  it('vai pela data do movimento, não pela ordem em que chega', () => {
    const out = row('out', 5, null, '2026-01-03');
    const second = row('in', 10, 6, '2026-01-02');
    const first = row('in', 5, 1, '2026-01-01');
    const position = replayStockMovementsFifo([out, second, first]);
    expect(position.layers).toEqual([{ quantity: 10, unitCost: 6 }]);
  });

  it('o custo que uma saída tem gravado não conta', () => {
    const position = replayStockMovementsFifo([
      row('in', 4, 5, '2026-01-01'),
      row('out', 1, 999, '2026-01-02'),
    ]);
    expect(position.value).toBe(15);
  });

  it('as entradas sem custo e os acertos para cima entram ao custo da última com custo', () => {
    const position = replayStockMovementsFifo([
      row('adjustment', 2, null, '2026-01-01'),
      row('in', 3, 7, '2026-01-02'),
      row('in', 1, null, '2026-01-03'),
      row('adjustment', 1, null, '2026-01-04'),
    ]);
    expect(position.layers).toEqual([
      { quantity: 2, unitCost: 0 },
      { quantity: 3, unitCost: 7 },
      { quantity: 1, unitCost: 7 },
      { quantity: 1, unitCost: 7 },
    ]);
    expect(position.value).toBe(35);
  });

  it('um acerto para baixo gasta como uma saída', () => {
    const position = replayStockMovementsFifo([
      row('in', 5, 2, '2026-01-01'),
      row('in', 5, 3, '2026-01-02'),
      row('adjustment', -6, null, '2026-01-03'),
    ]);
    expect(position.layers).toEqual([{ quantity: 4, unitCost: 3 }]);
  });

  it('o que sai a descoberto é tapado pela entrada seguinte (ficam as últimas a entrar)', () => {
    const position = replayStockMovementsFifo([
      row('in', 2, 1, '2026-01-01'),
      row('out', 5, null, '2026-01-02'),
      row('in', 10, 4, '2026-01-03'),
    ]);
    expect(position.quantity).toBe(7);
    expect(position.layers).toEqual([{ quantity: 7, unitCost: 4 }]);
    expect(position.value).toBe(28);
  });

  it('com o stock negativo no fim, não há valor', () => {
    const position = replayStockMovementsFifo([
      row('in', 2, 1, '2026-01-01'),
      row('out', 5, null, '2026-01-02'),
    ]);
    expect(position.quantity).toBe(-3);
    expect(position.value).toBe(0);
    expect(position.averageUnitCost).toBe(0);
  });

  it('aceita os Decimal do Prisma (em string)', () => {
    const position = replayStockMovementsFifo([
      {
        ...row('in', 0, null, '2026-01-01'),
        quantity: '2.5',
        unitCost: '4.0000',
      },
    ]);
    expect(position.value).toBe(10);
  });
});

describe('stockOutflowUnitCost', () => {
  const rows = [row('in', 10, 2, '2026-01-01'), row('in', 10, 4, '2026-01-02')];

  it('no médio é o médio ponderado do momento', () => {
    expect(stockOutflowUnitCost(rows, 'average', 15)).toBe(3);
  });

  it('no FIFO é o custo das camadas que gasta', () => {
    // 10 a 2 + 5 a 4 = 40 ÷ 15
    expect(stockOutflowUnitCost(rows, 'fifo', 15)).toBeCloseTo(40 / 15, 10);
    expect(stockOutflowUnitCost(rows, 'fifo', 5)).toBe(2);
  });

  it('no FIFO, o que falta conta ao custo da última camada', () => {
    // 10 a 2 + 10 a 4 + 5 a 4 = 80 ÷ 25
    expect(stockOutflowUnitCost(rows, 'fifo', 25)).toBe(3.2);
  });

  it('não mexe nos movimentos que recebe', () => {
    stockOutflowUnitCost(rows, 'fifo', 15);
    expect(stockOutflowUnitCost(rows, 'fifo', 10)).toBe(2);
  });
});
