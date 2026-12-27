import { ProductionWithRelations } from '../repositories/company-production-repository';
import { calculateDepreciation } from 'src/company-asset/helpers/calculateDepreciation';
import { ProductionPlan } from './planProduction';

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * A produção como o ecrã a lê, com a decomposição do custo:
 *
 * - concluída: o que ficou congelado — as matérias-primas pelo custo das saídas
 *   dela, a mão de obra, as máquinas pelo que sobra do total (repartido pelas
 *   horas × o custo por hora de cada uma) e o total e o custo por peça;
 * - rascunho: a estimativa (`plan`) com o stock e os custos de agora, o que falta
 *   e as máquinas sem custo por hora;
 * - cancelada: só os totais com que tinha sido concluída.
 */
export function describeProduction(
  production: ProductionWithRelations,
  plan: ProductionPlan | null,
) {
  const { movements, usage, inputs, ...rest } = production;
  const lines = {
    inputs: inputs.map((input) => ({
      id: input.id,
      itemId: input.itemId,
      quantity: Number(input.quantity),
      item: input.item,
    })),
    machines: usage.map((row) => ({
      id: row.id,
      assetId: row.assetId,
      hours: Number(row.hours),
      asset: {
        id: row.asset.id,
        name: row.asset.name,
        usefulLifeHours: row.asset.usefulLifeHours,
      },
    })),
  };

  if (production.status === 'draft' && plan) {
    return {
      ...rest,
      ...lines,
      breakdown: {
        estimated: true,
        inputs: plan.inputs,
        machines: plan.machines.map((machine) => ({
          assetId: machine.assetId,
          assetName: machine.assetName,
          hours: machine.hours,
          costPerHour: machine.costPerHour,
          cost: machine.cost,
        })),
        inputsCost: plan.cost.inputsCost,
        machinesCost: plan.cost.machinesCost,
        laborCost: plan.cost.laborCost,
        totalCost: plan.cost.totalCost,
        unitCost: plan.cost.unitCost,
        shortfalls: plan.shortfalls,
        missingRates: plan.missingRates,
      },
    };
  }

  if (production.status !== 'completed') {
    return { ...rest, ...lines, breakdown: null };
  }

  const outs = movements.filter((movement) => movement.type === 'out');
  const inputRows = inputs.map((input) => {
    const out = outs.find((movement) => movement.itemId === input.itemId);
    const quantity = Number(input.quantity);
    const unitCost =
      out?.unitCost === null || out?.unitCost === undefined
        ? 0
        : Number(out.unitCost);
    return {
      itemId: input.itemId,
      itemName: input.item.name,
      stockUnit: input.item.stockUnit,
      quantity,
      unitCost,
      cost: round2(quantity * unitCost),
    };
  });
  const inputsCost = round2(inputRows.reduce((sum, row) => sum + row.cost, 0));
  const laborCost = round2(Number(production.laborCost ?? 0));
  const totalCost = round2(Number(production.totalCost ?? 0));
  const machinesCost = round2(Math.max(0, totalCost - inputsCost - laborCost));

  // As máquinas pelo que sobra do total congelado, na proporção das horas × o custo por hora
  const weights = usage.map(
    (row) =>
      Number(row.hours) * (calculateDepreciation(row.asset).costPerHour ?? 0),
  );
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const hoursSum = usage.reduce((sum, row) => sum + Number(row.hours), 0);
  const machineRows = usage.map((row, index) => {
    const share =
      weightSum > 0
        ? weights[index] / weightSum
        : hoursSum > 0
          ? Number(row.hours) / hoursSum
          : 0;
    const hours = Number(row.hours);
    const cost = round2(machinesCost * share);
    return {
      assetId: row.assetId,
      assetName: row.asset.name,
      hours,
      costPerHour: hours > 0 ? Number((cost / hours).toFixed(4)) : null,
      cost,
    };
  });

  return {
    ...rest,
    ...lines,
    breakdown: {
      estimated: false,
      inputs: inputRows,
      machines: machineRows,
      inputsCost,
      machinesCost,
      laborCost,
      totalCost,
      unitCost: Number(production.unitCost ?? 0),
      shortfalls: [],
      missingRates: [],
    },
  };
}
