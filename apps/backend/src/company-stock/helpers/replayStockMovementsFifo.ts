import { compareStockMovements, StockRow } from './compareStockMovements';

/** Uma camada do FIFO: o que ainda está em mão de uma entrada, ao custo dela. */
export interface FifoLayer {
  quantity: number;
  unitCost: number;
}

export interface FifoPosition {
  quantity: number;
  // O valor do que está em mão (a soma das camadas), sem arredondar
  value: number;
  // O valor ÷ a quantidade (0 sem nada em mão)
  averageUnitCost: number;
  // As camadas que sobram, da mais antiga à mais recente
  layers: FifoLayer[];
  // O custo da última entrada com custo (o das entradas sem custo e das que faltam)
  lastCost: number;
}

/**
 * O stock de um item pelo **FIFO** (primeiro a entrar, primeiro a sair), pelos
 * movimentos por ordem de data (`occurredAt`, depois `createdAt`).
 *
 * - Uma entrada com custo é uma camada nova, ao custo dela.
 * - Uma entrada sem custo e um acerto para cima são uma camada ao custo da última
 *   entrada com custo (0 se ainda não houve nenhuma).
 * - Uma saída e um acerto para baixo gastam as camadas da mais antiga para a mais
 *   recente. O que sai sem camadas fica a descoberto (a quantidade negativa) e a
 *   entrada seguinte tapa-o primeiro: o que fica em mão é sempre o que entrou por
 *   último — é o que o saldo em SQL também conta.
 *
 * Puro, para o mesmo cálculo servir o custo de uma venda, o de uma produção e os
 * testes. O custo que uma saída já tem gravado (o de uma venda) não conta aqui.
 */
export function replayStockMovementsFifo(rows: StockRow[]): FifoPosition {
  const layers: FifoLayer[] = [];
  // O que saiu sem haver em mão (à espera de uma entrada que o tape)
  let uncovered = 0;
  let lastCost = 0;

  for (const row of [...rows].sort(compareStockMovements)) {
    const amount = Number(row.quantity);
    const delta = row.type === 'out' ? -Math.abs(amount) : amount;

    if (delta < 0) {
      uncovered += consumeLayers(layers, -delta).missing;
      continue;
    }
    if (delta === 0) continue;

    const cost =
      row.type === 'in' && row.unitCost !== null && row.unitCost !== undefined
        ? Number(row.unitCost)
        : null;
    if (cost !== null) lastCost = cost;

    // A entrada tapa primeiro o que já tinha saído a descoberto
    const covering = Math.min(uncovered, delta);
    uncovered -= covering;
    if (delta - covering > 0) {
      layers.push({ quantity: delta - covering, unitCost: cost ?? lastCost });
    }
  }

  const inHand = layers.reduce((sum, layer) => sum + layer.quantity, 0);
  const value = layers.reduce(
    (sum, layer) => sum + layer.quantity * layer.unitCost,
    0,
  );
  const quantity = inHand - uncovered;

  return {
    quantity,
    value,
    averageUnitCost: inHand > 0 ? value / inHand : 0,
    layers,
    lastCost,
  };
}

/**
 * Tira `quantity` das camadas (a mais antiga primeiro) e diz quanto custou e
 * quanto faltou. Mexe nas camadas que recebe.
 */
export function consumeLayers(layers: FifoLayer[], quantity: number) {
  let left = quantity;
  let cost = 0;

  while (left > 0 && layers.length > 0) {
    const layer = layers[0];
    const taken = Math.min(layer.quantity, left);
    cost += taken * layer.unitCost;
    layer.quantity -= taken;
    left -= taken;
    // Os restos dos arredondamentos não ficam como camada
    if (layer.quantity <= 1e-12) layers.shift();
  }

  return { cost, missing: left > 1e-12 ? left : 0 };
}
