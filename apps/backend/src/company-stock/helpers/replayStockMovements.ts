import { compareStockMovements, StockRow } from './compareStockMovements';

export interface StockPosition {
  quantity: number;
  // O custo médio ponderado móvel, sem arredondar
  averageUnitCost: number;
}

/**
 * O custo médio ponderado **móvel** (perpétuo) de um item, pelos movimentos por
 * ordem de data (`occurredAt`, depois `createdAt`).
 *
 * - Uma entrada com custo refaz o médio: (quantidade × médio + entrada × custo)
 *   ÷ (quantidade + entrada). Com o stock a zero ou abaixo, o médio passa a ser
 *   o custo dela (não há nada em mão para pesar).
 * - Uma saída, um acerto ou uma entrada sem custo mexem só na quantidade: saem
 *   (ou entram) ao médio do momento, que fica igual.
 *
 * Por isso a saída de hoje "re-baseia" o médio de amanhã: as compras de antes
 * só pesam na parte que ainda está em mão. Puro, para o mesmo cálculo servir o
 * saldo, o custo de uma venda e os testes.
 */
export function replayStockMovements(rows: StockRow[]): StockPosition {
  let quantity = 0;
  let average = 0;

  for (const row of [...rows].sort(compareStockMovements)) {
    const amount = Number(row.quantity);

    if (row.type === 'out') {
      quantity -= Math.abs(amount);
      continue;
    }

    const cost =
      row.unitCost === null || row.unitCost === undefined
        ? null
        : Number(row.unitCost);

    if (row.type === 'in' && cost !== null && amount > 0) {
      average =
        quantity <= 0
          ? cost
          : (quantity * average + amount * cost) / (quantity + amount);
    }

    quantity += amount;
  }

  return { quantity, averageUnitCost: average };
}
