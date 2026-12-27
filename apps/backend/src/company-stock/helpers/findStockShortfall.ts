import { compareStockMovements, StockRow } from './compareStockMovements';

// Arredondamentos dos decimais não contam como falta
const EPSILON = 1e-9;

export interface StockShortfall {
  // A quantidade mais baixa a que o item chega (negativa)
  quantity: number;
  // O dia em que chega lá
  occurredAt: Date;
}

/**
 * Se o stock de um item fica negativo nalgum ponto a partir de uma mudança.
 *
 * `rows` são os movimentos do item **depois** da mudança (com a saída nova, ou
 * sem a entrada que sai); `from` é o ponto da mudança (o dia e a hora em que se
 * grava). O saldo corre por ordem de data e vê-se em cada ponto a partir dali:
 * uma saída com data para trás não pode deixar a descoberto uma saída que já
 * estava registada depois dela, mesmo que no fim o total chegue. Os pontos de
 * antes não mudam com ela e não se veem.
 */
export function findStockShortfall(
  rows: StockRow[],
  from: Pick<StockRow, 'occurredAt' | 'createdAt'>,
): StockShortfall | null {
  const start = { id: '', ...from };
  let quantity = 0;
  let lowest: StockShortfall | null = null;

  for (const row of [...rows].sort(compareStockMovements)) {
    const amount = Number(row.quantity);
    quantity += row.type === 'out' ? -Math.abs(amount) : amount;

    if (compareStockMovements(row, start) < 0) continue;
    if (quantity < -EPSILON && (!lowest || quantity < lowest.quantity)) {
      lowest = {
        quantity: Number(quantity.toFixed(3)),
        occurredAt: row.occurredAt,
      };
    }
  }

  return lowest;
}
