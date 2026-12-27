import { planProduction } from './planProduction';
import { ProductionWithRelations } from '../repositories/company-production-repository';
import { StockMovementWithItem } from 'src/company-stock/repositories/company-stock-repository';

const item = { id: 'pla', name: 'PLA', slug: 'pla', stockUnit: 'g' };
let seq = 0;
const movement = (
  type: string,
  quantity: number,
  unitCost: number | null,
  day: string,
) =>
  ({
    id: `m${(seq += 1)}`,
    itemId: 'pla',
    type,
    quantity,
    unitCost,
    occurredAt: new Date(`${day}T00:00:00Z`),
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, seq)),
    item,
  }) as unknown as StockMovementWithItem;

const production = (quantity: number) =>
  ({
    id: 'p1',
    date: new Date('2026-02-01T00:00:00Z'),
    outputItemId: 'peca',
    outputQuantity: 2,
    laborCost: 5,
    inputs: [{ id: 'i1', itemId: 'pla', quantity, item }],
    usage: [
      {
        id: 'u1',
        assetId: 'a1',
        hours: 4,
        asset: {
          id: 'a1',
          name: 'Impressora',
          acquisitionValue: 1100,
          acquisitionDate: new Date('2025-01-01T00:00:00Z'),
          depreciationRate: 25,
          residualValue: 100,
          usefulLifeHours: 2000,
          disposedAt: null,
          disposalValue: null,
          status: 'em_uso',
        },
      },
    ],
  }) as unknown as ProductionWithRelations;

describe('planProduction', () => {
  const movements = [
    movement('in', 500, 0.02, '2026-01-01'),
    movement('in', 500, 0.04, '2026-01-10'),
  ];

  it('custa as matérias-primas pelo método, as horas pelo custo por hora e soma a mão de obra', () => {
    const plan = planProduction(production(600), movements, 'fifo');
    // FIFO: 500 × 0,02 + 100 × 0,04 = 14; máquina: 4 h × (1000 ÷ 2000) = 2; + 5
    expect(plan.inputs[0]).toMatchObject({
      quantity: 600,
      cost: 14,
      available: 1000,
    });
    expect(plan.machines[0]).toMatchObject({ costPerHour: 0.5, cost: 2 });
    expect(plan.cost.totalCost).toBe(21);
    expect(plan.cost.unitCost).toBe(10.5);
    expect(plan.shortfalls).toEqual([]);
    expect(
      planProduction(production(600), movements, 'average').cost.inputsCost,
    ).toBe(18);
  });

  it('diz o que falta no dia', () => {
    const plan = planProduction(production(1200), movements, 'average');
    expect(plan.shortfalls).toEqual([
      {
        itemId: 'pla',
        itemName: 'PLA',
        stockUnit: 'g',
        available: 1000,
        requested: 1200,
      },
    ]);
  });

  it('não deixa a descoberto uma saída de depois', () => {
    const later = [...movements, movement('out', 800, null, '2026-03-01')];
    const plan = planProduction(production(300), later, 'average');
    expect(plan.shortfalls[0]).toMatchObject({
      available: 200,
      requested: 300,
    });
  });
});
