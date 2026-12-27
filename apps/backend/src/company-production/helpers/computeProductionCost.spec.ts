import { computeProductionCost } from './computeProductionCost';
import { stockOutflowUnitCost } from 'src/company-stock/helpers/stockOutflowUnitCost';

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

describe('computeProductionCost', () => {
  it('soma as matérias-primas, as horas de máquina e a mão de obra e divide pelas peças', () => {
    const cost = computeProductionCost({
      inputs: [
        { quantity: 250, unitCost: 0.02 },
        { quantity: 2, unitCost: 1.5 },
      ],
      machines: [{ hours: 3.5, costPerHour: 0.4 }],
      laborCost: 10,
      outputQuantity: 4,
    });
    expect(cost.inputsCost).toBe(8);
    expect(cost.machinesCost).toBe(1.4);
    expect(cost.laborCost).toBe(10);
    expect(cost.totalCost).toBe(19.4);
    expect(cost.unitCost).toBe(4.85);
    expect(cost.inputs).toEqual([
      { unitCost: 0.02, cost: 5 },
      { unitCost: 1.5, cost: 3 },
    ]);
  });

  it('o custo por unidade de cada matéria-prima fica com 6 casas, e a linha conta com ele', () => {
    const cost = computeProductionCost({
      inputs: [{ quantity: 3, unitCost: 1 / 3 }],
      machines: [],
      laborCost: null,
      outputQuantity: 3,
    });
    expect(cost.inputs[0].unitCost).toBe(0.333333);
    expect(cost.totalCost).toBe(1);
    expect(cost.unitCost).toBe(0.333333);
  });

  it('as matérias-primas pelo método da empresa (médio vs FIFO)', () => {
    const rows = [
      row('in', 100, 0.02, '2026-01-01'),
      row('in', 100, 0.04, '2026-01-02'),
    ];
    const make = (method: 'average' | 'fifo') =>
      computeProductionCost({
        inputs: [
          { quantity: 125, unitCost: stockOutflowUnitCost(rows, method, 125) },
        ],
        machines: [],
        laborCost: null,
        outputQuantity: 1,
      }).totalCost;
    // Médio: 125 × 0,03 = 3,75; FIFO: 100 × 0,02 + 25 × 0,04 = 3
    expect(make('average')).toBe(3.75);
    expect(make('fifo')).toBe(3);
  });

  it('sem nada a custar, é 0', () => {
    expect(
      computeProductionCost({
        inputs: [],
        machines: [],
        laborCost: null,
        outputQuantity: 2,
      }),
    ).toMatchObject({ totalCost: 0, unitCost: 0 });
  });
});
