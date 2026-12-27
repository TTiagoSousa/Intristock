import {
  compareStockMovements,
  StockRow,
} from 'src/company-stock/helpers/compareStockMovements';
import { findStockShortfall } from 'src/company-stock/helpers/findStockShortfall';
import { replayStockMovements } from 'src/company-stock/helpers/replayStockMovements';
import {
  StockCostMethod,
  stockOutflowUnitCost,
} from 'src/company-stock/helpers/stockOutflowUnitCost';
import { calculateDepreciation } from 'src/company-asset/helpers/calculateDepreciation';
import { StockMovementWithItem } from 'src/company-stock/repositories/company-stock-repository';
import { ProductionWithRelations } from '../repositories/company-production-repository';
import { computeProductionCost, ProductionCost } from './computeProductionCost';

export interface ProductionPlan {
  inputs: {
    itemId: string;
    itemName: string;
    stockUnit: string | null;
    quantity: number;
    // O custo por unidade no dia, pelo método da empresa, e o da linha
    unitCost: number;
    cost: number;
    // O que há em mão no dia, antes da produção
    available: number;
  }[];
  // As matérias-primas que faltam (no dia ou numa saída de depois que ficava a
  // descoberto): `available` é o máximo que se pode tirar
  shortfalls: {
    itemId: string;
    itemName: string;
    stockUnit: string | null;
    available: number;
    requested: number;
  }[];
  machines: {
    usageId: string;
    assetId: string;
    assetName: string;
    hours: number;
    costPerHour: number | null;
    cost: number;
  }[];
  // As máquinas sem custo por hora (sem vida útil em horas)
  missingRates: string[];
  cost: ProductionCost;
}

/**
 * O que concluir uma produção faz, pelos movimentos dos itens (`movements`) e o
 * método de custeio da empresa: o custo de cada matéria-prima no dia dela (as
 * saídas ficam a seguir a tudo o que já está gravado nesse dia), as horas de
 * máquina ao custo por hora de cada ativo e o custo da peça. Diz o que falta em
 * vez de lançar: serve a conclusão (que recusa) e a estimativa de um rascunho.
 */
export function planProduction(
  production: ProductionWithRelations,
  movements: StockMovementWithItem[],
  method: StockCostMethod,
  now: Date = new Date(),
): ProductionPlan {
  const point = { id: '', occurredAt: production.date, createdAt: now };
  const shortfalls: ProductionPlan['shortfalls'] = [];

  const inputs = production.inputs.map((input) => {
    const quantity = Number(input.quantity);
    const rows: StockRow[] = movements.filter(
      (row) => row.itemId === input.itemId,
    );
    const before = rows.filter((row) => compareStockMovements(row, point) < 0);
    const available = Number(replayStockMovements(before).quantity.toFixed(3));

    const shortfall = findStockShortfall(
      [...rows, { ...point, id: '~', type: 'out', quantity, unitCost: null }],
      point,
    );
    if (shortfall) {
      shortfalls.push({
        itemId: input.itemId,
        itemName: input.item.name,
        stockUnit: input.item.stockUnit,
        available: Math.max(
          0,
          Number((shortfall.quantity + quantity).toFixed(3)),
        ),
        requested: quantity,
      });
    }

    return {
      itemId: input.itemId,
      itemName: input.item.name,
      stockUnit: input.item.stockUnit,
      quantity,
      unitCost: stockOutflowUnitCost(before, method, quantity),
      available,
    };
  });

  const missingRates: string[] = [];
  const machines = production.usage.map((usage) => {
    const { costPerHour } = calculateDepreciation(usage.asset);
    if (costPerHour === null) missingRates.push(usage.asset.name);
    return {
      usageId: usage.id,
      assetId: usage.assetId,
      assetName: usage.asset.name,
      hours: Number(usage.hours),
      costPerHour,
    };
  });

  const cost = computeProductionCost({
    inputs: inputs.map((input) => ({
      quantity: input.quantity,
      unitCost: input.unitCost,
    })),
    machines: machines.map((machine) => ({
      hours: machine.hours,
      costPerHour: machine.costPerHour ?? 0,
    })),
    laborCost:
      production.laborCost === null ? null : Number(production.laborCost),
    outputQuantity: Number(production.outputQuantity),
  });

  return {
    inputs: inputs.map((input, index) => ({
      ...input,
      unitCost: cost.inputs[index].unitCost,
      cost: cost.inputs[index].cost,
    })),
    shortfalls,
    machines: machines.map((machine, index) => ({
      ...machine,
      cost: cost.machines[index].cost,
    })),
    missingRates,
    cost,
  };
}
