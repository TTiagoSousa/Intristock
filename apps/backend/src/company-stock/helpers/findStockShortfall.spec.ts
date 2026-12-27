import { findStockShortfall } from './findStockShortfall';

let seq = 0;
const row = (
  type: string,
  quantity: number,
  day: string,
  id = `m${(seq += 1)}`,
) => ({
  id,
  type,
  quantity,
  unitCost: null,
  occurredAt: new Date(`${day}T00:00:00Z`),
  createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, (seq += 1))),
});
const at = (day: string, createdAt = new Date('2030-01-01T00:00:00Z')) => ({
  occurredAt: new Date(`${day}T00:00:00Z`),
  createdAt,
});

describe('findStockShortfall', () => {
  it('uma saída que cabe não falta nada', () => {
    const rows = [row('in', 10, '2026-01-01'), row('out', 4, '2026-01-05')];
    expect(findStockShortfall(rows, at('2026-01-05'))).toBeNull();
  });

  it('uma saída com data para trás não pode levar o que uma saída de depois já gastou', () => {
    // 10 entram a 1, saem 8 a 10; uma saída de 5 a 5 deixa o total a -3 (no fim, não no dia 5)
    const rows = [
      row('in', 10, '2026-01-01'),
      row('out', 8, '2026-01-10'),
      row('out', 5, '2026-01-05'),
    ];
    expect(findStockShortfall(rows, at('2026-01-05'))).toEqual({
      quantity: -3,
      occurredAt: new Date('2026-01-10T00:00:00Z'),
    });
  });

  it('uma saída antes da entrada falta nesse dia, mesmo que o fim feche', () => {
    // A saída de 5 a 1 vem antes da entrada de 10 a 3: o fim dá 5, mas a 1 estava a -5
    const rows = [row('in', 10, '2026-01-03'), row('out', 5, '2026-01-01')];
    expect(findStockShortfall(rows, at('2026-01-01', new Date(0)))).toEqual({
      quantity: -5,
      occurredAt: new Date('2026-01-01T00:00:00Z'),
    });
  });

  it('os pontos antes da mudança não se veem (um negativo antigo não trava o que vem depois)', () => {
    const rows = [
      row('out', 2, '2026-01-01'),
      row('in', 10, '2026-01-02'),
      row('out', 3, '2026-01-05'),
    ];
    expect(findStockShortfall(rows, at('2026-01-05'))).toBeNull();
  });

  it('tirar uma entrada vê cada ponto desde o dia dela', () => {
    // Sem a entrada de 5 a 2, a saída de 7 a 4 fica a descoberto
    const rows = [
      row('in', 4, '2026-01-01'),
      row('out', 7, '2026-01-04'),
      row('in', 10, '2026-01-06'),
    ];
    const removed = at('2026-01-02', new Date(Date.UTC(2026, 0, 1)));
    expect(findStockShortfall(rows, removed)).toEqual({
      quantity: -3,
      occurredAt: new Date('2026-01-04T00:00:00Z'),
    });
  });

  it('os acertos contam com o sinal deles e os arredondamentos não faltam', () => {
    const rows = [
      row('in', 0.3, '2026-01-01'),
      row('adjustment', -0.1, '2026-01-02'),
      row('out', 0.2, '2026-01-03'),
    ];
    expect(findStockShortfall(rows, at('2026-01-02', new Date(0)))).toBeNull();
  });
});
