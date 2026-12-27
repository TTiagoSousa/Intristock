// O custo de uma produção: o que gastou do stock, as horas de máquina e a mão de
// obra, a dividir pelas peças feitas. Puro, para a conclusão, a estimativa de um
// rascunho e os testes darem o mesmo número.

export interface ProductionCostInput {
  // As matérias-primas: a quantidade (na unidade de stock) e o custo por unidade
  // dela no dia da produção, pelo método da empresa
  inputs: { quantity: number; unitCost: number }[];
  // As máquinas: as horas e o custo por hora de cada uma
  machines: { hours: number; costPerHour: number }[];
  laborCost: number | null;
  outputQuantity: number;
}

export interface ProductionCost {
  // O custo por unidade de cada matéria-prima com 6 casas (o que fica na saída
  // do stock: com 4, 600 g a 0,02333 €/g perdiam 2 cêntimos) e o custo da linha
  inputs: { unitCost: number; cost: number }[];
  machines: { cost: number }[];
  inputsCost: number;
  machinesCost: number;
  laborCost: number;
  totalCost: number;
  // O custo por peça, com 6 casas pela mesma razão
  unitCost: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

export function computeProductionCost(
  input: ProductionCostInput,
): ProductionCost {
  const inputs = input.inputs.map((line) => {
    const unitCost = round6(line.unitCost);
    return { unitCost, cost: round2(line.quantity * unitCost) };
  });
  const machines = input.machines.map((line) => ({
    cost: round2(line.hours * line.costPerHour),
  }));

  const inputsCost = round2(inputs.reduce((sum, line) => sum + line.cost, 0));
  const machinesCost = round2(
    machines.reduce((sum, line) => sum + line.cost, 0),
  );
  const laborCost = round2(input.laborCost ?? 0);
  const totalCost = round2(inputsCost + machinesCost + laborCost);

  return {
    inputs,
    machines,
    inputsCost,
    machinesCost,
    laborCost,
    totalCost,
    unitCost:
      input.outputQuantity > 0 ? round6(totalCost / input.outputQuantity) : 0,
  };
}
