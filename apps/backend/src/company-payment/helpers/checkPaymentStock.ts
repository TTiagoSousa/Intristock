import { BadRequestException } from '@nestjs/common';
import { StockMovementWithItem } from 'src/company-stock/repositories/company-stock-repository';
import { assertEnoughStock } from 'src/company-stock/helpers/assertStockInput';
import {
  compareStockMovements,
  StockRow,
} from 'src/company-stock/helpers/compareStockMovements';
import { findStockShortfall } from 'src/company-stock/helpers/findStockShortfall';
import { formatStockDay } from 'src/company-stock/helpers/formatStockDay';
import {
  StockCostMethod,
  stockOutflowUnitCost,
} from 'src/company-stock/helpers/stockOutflowUnitCost';
import { CompanyStockMovementInput } from '../repositories/company-payment-repository';

// O custo por unidade de stock com 4 casas, como o das entradas
const roundUnitCost = (value: number) => Math.round(value * 10000) / 10000;

/** O que um pagamento vai fazer ao stock, para se ver com o stock trancado. */
export interface PaymentStockPlan {
  paymentId: string;
  // Os movimentos que ele já tem saem (deixa de estar concluído, ou apaga-se)
  removeOwn?: boolean;
  // Os que ele já tem passam para este dia (a data do pagamento mudou)
  moveOwnTo?: Date;
  // Os que entram agora, no dia `addAt` (concluir uma compra ou uma venda)
  add?: CompanyStockMovementInput[];
  addAt?: Date;
  // Quando se grava: os que entram ficam depois dos já gravados nesse dia
  now: Date;
  // O nome e a unidade dos itens (para as mensagens de um item ainda sem movimentos)
  items?: Record<string, { name: string; stockUnit: string | null }>;
  // Como a empresa custeia as saídas (`Company.stockCostMethod`); sem ele, o médio
  costMethod?: StockCostMethod;
}

/**
 * Confirma, com os movimentos dos itens já trancados (`current`), que o que o
 * pagamento faz ao stock não o deixa negativo em ponto nenhum a partir da
 * mudança — uma venda com data para trás não pode levar o que uma saída de
 * depois já gastou — e põe o custo das saídas de uma venda: o médio ponderado
 * móvel do item no dia dela (fica congelado, é o custo da venda).
 *
 * Lança um 400 com a quantidade e o dia em que faltaria.
 */
export function checkPaymentStock(
  current: StockMovementWithItem[],
  plan: PaymentStockPlan,
): void {
  const added = plan.add ?? [];
  const addAt = plan.addAt ?? plan.now;
  const itemIds = new Set([
    ...added.map((movement) => movement.itemId),
    ...current
      .filter((row) => row.paymentId === plan.paymentId)
      .map((row) => row.itemId),
  ]);

  for (const itemId of itemIds) {
    const rows = current.filter((row) => row.itemId === itemId);
    const own = rows.filter((row) => row.paymentId === plan.paymentId);
    const others = rows.filter((row) => row.paymentId !== plan.paymentId);
    const kept: StockRow[] = plan.removeOwn
      ? []
      : own.map((row) =>
          plan.moveOwnTo ? { ...row, occurredAt: plan.moveOwnTo } : row,
        );

    const point = { id: '', occurredAt: addAt, createdAt: plan.now };
    const mine = added.filter((movement) => movement.itemId === itemId);

    // O custo de uma saída é o do item no dia dela, com o que havia até ali, pelo
    // método da empresa (o médio ponderado móvel, ou no FIFO as camadas mais
    // antigas); duas saídas do mesmo item gastam uma depois da outra
    const before: StockRow[] = [...others, ...kept].filter(
      (row) => compareStockMovements(row, point) < 0,
    );
    for (const movement of mine) {
      if (movement.type !== 'out') continue;
      movement.unitCost = roundUnitCost(
        stockOutflowUnitCost(before, plan.costMethod ?? 'average', movement.quantity),
      );
      before.push({ ...point, id: `~out${before.length}`, type: 'out', quantity: movement.quantity, unitCost: null });
    }

    const newRows: StockRow[] = mine.map((movement, index) => ({
      id: `~${index}`,
      type: movement.type,
      quantity: movement.quantity,
      unitCost: movement.unitCost,
      occurredAt: addAt,
      createdAt: plan.now,
    }));

    // O ponto mais cedo em que alguma coisa muda: daí em diante vê-se cada ponto
    const changes: Pick<StockRow, 'id' | 'occurredAt' | 'createdAt'>[] = [
      ...(mine.length > 0 ? [point] : []),
      ...(plan.removeOwn ? own.filter((row) => row.type !== 'out') : []),
      ...(plan.moveOwnTo && !plan.removeOwn
        ? own.flatMap((row) => [
            row,
            { ...row, occurredAt: plan.moveOwnTo as Date },
          ])
        : []),
    ];
    if (changes.length === 0) continue;
    const from = changes.reduce((first, change) =>
      compareStockMovements(change, first) < 0 ? change : first,
    );

    const shortfall = findStockShortfall(
      [...others, ...kept, ...newRows],
      from,
    );
    if (!shortfall) continue;

    const item = plan.items?.[itemId] ??
      rows[0]?.item ?? { name: itemId, stockUnit: null };
    const leaving = mine
      .filter((movement) => movement.type === 'out')
      .reduce((sum, movement) => sum + Math.abs(movement.quantity), 0);

    if (leaving > 0) {
      assertEnoughStock(
        item.name,
        item.stockUnit,
        Number((shortfall.quantity + leaving).toFixed(3)),
        leaving,
      );
    }

    const unit = item.stockUnit ? ` ${item.stockUnit}` : '';
    const day = formatStockDay(shortfall.occurredAt);
    throw new BadRequestException(
      plan.removeOwn
        ? `Sem esta compra, "${item.name}" ficava a ${shortfall.quantity}${unit} a ${day} — o stock que ela trouxe já foi gasto`
        : `Com esta data, "${item.name}" ficava a ${shortfall.quantity}${unit} a ${day} — há saídas que dependem deste stock`,
    );
  }
}
