import { StockRow } from './compareStockMovements';
import { replayStockMovements } from './replayStockMovements';
import {
  consumeLayers,
  replayStockMovementsFifo,
} from './replayStockMovementsFifo';

/** Como a empresa custeia o stock (`Company.stockCostMethod`). */
export const STOCK_COST_METHODS = ['average', 'fifo'] as const;
export type StockCostMethod = (typeof STOCK_COST_METHODS)[number];

export const toStockCostMethod = (
  value: string | null | undefined,
): StockCostMethod => (value === 'fifo' ? 'fifo' : 'average');

/**
 * O custo por unidade de uma saída de `quantity` depois de `before` (os
 * movimentos do item até ao ponto da saída), pelo método da empresa:
 *
 * - `average`: o médio ponderado móvel desse ponto;
 * - `fifo`: o custo das camadas mais antigas que ela gasta ÷ a quantidade. O que
 *   falte (sai mais do que há) conta ao custo da última camada ou, sem nenhuma,
 *   ao da última entrada com custo.
 *
 * Sem arredondar (quem grava arredonda às 4 casas das entradas).
 */
export function stockOutflowUnitCost(
  before: StockRow[],
  method: StockCostMethod,
  quantity: number,
): number {
  if (method === 'average') return replayStockMovements(before).averageUnitCost;

  const position = replayStockMovementsFifo(before);
  const amount = Math.abs(quantity);
  if (amount <= 0) {
    return position.layers[0]?.unitCost ?? position.lastCost;
  }

  const fallback =
    position.layers[position.layers.length - 1]?.unitCost ?? position.lastCost;
  const { cost, missing } = consumeLayers(position.layers, amount);
  return (cost + missing * fallback) / amount;
}
