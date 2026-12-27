import { replayStockMovements } from './replayStockMovements';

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

describe('replayStockMovements (médio ponderado móvel)', () => {
  it('pesa as entradas pela quantidade em mão', () => {
    const position = replayStockMovements([
      row('in', 10, 2, '2026-01-01'),
      row('in', 10, 4, '2026-01-02'),
    ]);
    expect(position).toEqual({ quantity: 20, averageUnitCost: 3 });
  });

  it('uma saída re-baseia: as compras de antes só pesam no que ficou', () => {
    // 10 a 2 €, saem 8 (ficam 2 a 2 €), entram 2 a 4 € → (2×2 + 2×4) ÷ 4 = 3 (o periódico dava 2,33)
    const position = replayStockMovements([
      row('in', 10, 2, '2026-01-01'),
      row('out', 8, null, '2026-01-02'),
      row('in', 2, 4, '2026-01-03'),
    ]);
    expect(position.quantity).toBe(4);
    expect(position.averageUnitCost).toBeCloseTo(3, 10);
  });

  it('vai pela data do movimento, não pela ordem em que chega', () => {
    const late = row('in', 2, 4, '2026-01-03');
    const out = row('out', 8, null, '2026-01-02');
    const first = row('in', 10, 2, '2026-01-01');
    expect(
      replayStockMovements([late, out, first]).averageUnitCost,
    ).toBeCloseTo(3, 10);
  });

  it('no mesmo dia, a ordem em que se gravaram', () => {
    const a = row('in', 10, 2, '2026-01-01');
    const b = row('out', 10, null, '2026-01-01');
    const c = row('in', 5, 6, '2026-01-01');
    // Saiu tudo antes da terceira: o médio recomeça nela
    expect(replayStockMovements([c, b, a]).averageUnitCost).toBe(6);
  });

  it('com o stock a zero ou negativo, a entrada seguinte recomeça o médio', () => {
    const position = replayStockMovements([
      row('in', 5, 2, '2026-01-01'),
      row('adjustment', -7, null, '2026-01-02'),
      row('in', 4, 10, '2026-01-03'),
    ]);
    expect(position).toEqual({ quantity: 2, averageUnitCost: 10 });
  });

  it('os acertos e as entradas sem custo mexem só na quantidade', () => {
    const position = replayStockMovements([
      row('in', 10, 3, '2026-01-01'),
      row('adjustment', 5, null, '2026-01-02'),
      row('in', 5, null, '2026-01-03'),
    ]);
    expect(position).toEqual({ quantity: 20, averageUnitCost: 3 });
  });

  it('sem entradas com custo, o médio é 0', () => {
    expect(replayStockMovements([])).toEqual({
      quantity: 0,
      averageUnitCost: 0,
    });
    expect(
      replayStockMovements([row('adjustment', 3, null, '2026-01-01')]),
    ).toEqual({ quantity: 3, averageUnitCost: 0 });
  });

  it('aceita os Decimal do Prisma (em string)', () => {
    const position = replayStockMovements([
      {
        ...row('in', 0, null, '2026-01-01'),
        quantity: '2.5',
        unitCost: '4.0000',
      },
    ]);
    expect(position).toEqual({ quantity: 2.5, averageUnitCost: 4 });
  });
});
