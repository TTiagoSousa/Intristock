import { BadRequestException } from '@nestjs/common';
import { derivePaymentEffects } from './derivePaymentEffects';

type FakeItem = {
  id: string;
  companyId: string;
  name: string;
  kind: string;
  stockPerUnit: number | null;
  stockUnit: string | null;
};

type FakeMovement = { itemId: string; type: string; quantity: number; unitCost: number | null; paymentId?: string };

const item = (over: Partial<FakeItem> & { id: string }): FakeItem => ({
  companyId: 'co',
  name: over.id,
  kind: 'stock',
  stockPerUnit: null,
  stockUnit: null,
  ...over,
});

const repos = (items: FakeItem[], movements: FakeMovement[] = []) => {
  const byId = new Map(items.map((entry) => [entry.id, entry]));
  const itemRepository = { findById: jest.fn(async (id: string) => byId.get(id) ?? null) };
  const stockRepository = {
    findAllByItemId: jest.fn(async (_companyId: string, itemId: string) =>
      movements
        .filter((movement) => movement.itemId === itemId)
        .map((movement, index) => ({
          id: `m${index}`,
          itemId: movement.itemId,
          type: movement.type,
          quantity: movement.quantity,
          unitCost: movement.unitCost,
          paymentId: movement.paymentId ?? null,
          occurredAt: new Date('2026-01-01T00:00:00Z'),
          item: { name: byId.get(itemId)?.name ?? itemId, stockUnit: byId.get(itemId)?.stockUnit ?? null },
        })),
    ),
  };
  return { itemRepository: itemRepository as never, stockRepository: stockRepository as never, stock: stockRepository };
};

describe('derivePaymentEffects', () => {
  it('numa compra, um item de stock entra com a quantidade × o que traz cada unidade e o custo por unidade de stock', async () => {
    // 2 bobines de 20 € com 1000 g cada → 2000 g a 0,02 €/g
    const { itemRepository, stockRepository } = repos([item({ id: 'pla', stockPerUnit: 1000 })]);
    const effects = await derivePaymentEffects('co', 'pay', [{ itemId: 'pla', quantity: 2, unitPrice: 20 }], itemRepository, stockRepository);
    expect(effects).toEqual({
      stockMovements: [{ itemId: 'pla', type: 'in', quantity: 2000, unitCost: 0.02 }],
      assets: [],
    });
  });

  it('o custo por unidade fica com 4 casas', async () => {
    // 20 / 1333 = 0,015003…
    const { itemRepository, stockRepository } = repos([item({ id: 'pla', stockPerUnit: 1333 })]);
    const { stockMovements } = await derivePaymentEffects('co', 'pay', [{ itemId: 'pla', quantity: 1, unitPrice: 20 }], itemRepository, stockRepository);
    expect(stockMovements[0].unitCost).toBe(0.015);
  });

  it('sem stockPerUnit cada unidade comprada é uma de stock', async () => {
    const { itemRepository, stockRepository } = repos([item({ id: 'parafuso' })]);
    const { stockMovements } = await derivePaymentEffects('co', 'pay', [{ itemId: 'parafuso', quantity: 3, unitPrice: 0.5 }], itemRepository, stockRepository);
    expect(stockMovements).toEqual([{ itemId: 'parafuso', type: 'in', quantity: 3, unitCost: 0.5 }]);
  });

  it('um ativo abre uma ficha por unidade, com o preço aos cêntimos', async () => {
    const { itemRepository, stockRepository } = repos([item({ id: 'printer', name: 'Impressora', kind: 'asset' })]);
    const { assets, stockMovements } = await derivePaymentEffects(
      'co',
      'pay',
      [{ itemId: 'printer', quantity: 2, unitPrice: 299.994 }],
      itemRepository,
      stockRepository,
    );
    expect(stockMovements).toEqual([]);
    expect(assets).toHaveLength(2);
    expect(assets[0]).toEqual({
      itemId: 'printer',
      name: 'Impressora',
      category: 'equipamento_basico',
      acquisitionValue: 299.99,
      depreciationRate: 0,
    });
  });

  it('uma despesa não deixa nada', async () => {
    const { itemRepository, stockRepository } = repos([item({ id: 'luz', kind: 'expense' })]);
    expect(
      await derivePaymentEffects('co', 'pay', [{ itemId: 'luz', quantity: 1, unitPrice: 50 }], itemRepository, stockRepository),
    ).toEqual({ stockMovements: [], assets: [] });
  });

  it('recusa um item que não existe ou de outra empresa', async () => {
    const { itemRepository, stockRepository } = repos([item({ id: 'other', companyId: 'outra' })]);
    await expect(
      derivePaymentEffects('co', 'pay', [{ itemId: 'nope', quantity: 1, unitPrice: 1 }], itemRepository, stockRepository),
    ).rejects.toThrow(BadRequestException);
    await expect(
      derivePaymentEffects('co', 'pay', [{ itemId: 'other', quantity: 1, unitPrice: 1 }], itemRepository, stockRepository),
    ).rejects.toThrow(BadRequestException);
  });

  it('numa venda o stock sai com o custo médio do momento e um ativo não abre ficha', async () => {
    // Entrou 10 a 2 € e 10 a 4 € → médio 3 €
    const { itemRepository, stockRepository } = repos(
      [item({ id: 'pla' }), item({ id: 'printer', kind: 'asset' })],
      [
        { itemId: 'pla', type: 'in', quantity: 10, unitCost: 2 },
        { itemId: 'pla', type: 'in', quantity: 10, unitCost: 4 },
      ],
    );
    const effects = await derivePaymentEffects(
      'co',
      'receive',
      [
        { itemId: 'pla', quantity: 5, unitPrice: 9 },
        { itemId: 'printer', quantity: 1, unitPrice: 500 },
      ],
      itemRepository,
      stockRepository,
    );
    expect(effects).toEqual({ stockMovements: [{ itemId: 'pla', type: 'out', quantity: 5, unitCost: 3 }], assets: [] });
  });

  it('não vende mais do que há em mão', async () => {
    const { itemRepository, stockRepository } = repos([item({ id: 'pla' })], [{ itemId: 'pla', type: 'in', quantity: 4, unitCost: 1 }]);
    await expect(
      derivePaymentEffects('co', 'receive', [{ itemId: 'pla', quantity: 5, unitPrice: 9 }], itemRepository, stockRepository),
    ).rejects.toThrow(BadRequestException);
  });

  it('duas linhas do mesmo item contam juntas contra o saldo', async () => {
    const { itemRepository, stockRepository } = repos([item({ id: 'pla' })], [{ itemId: 'pla', type: 'in', quantity: 5, unitCost: 1 }]);
    await expect(
      derivePaymentEffects(
        'co',
        'receive',
        [
          { itemId: 'pla', quantity: 3, unitPrice: 9 },
          { itemId: 'pla', quantity: 3, unitPrice: 9 },
        ],
        itemRepository,
        stockRepository,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('ao recalcular, o stock que o próprio pagamento trouxe não conta', async () => {
    // Há 5 de uma compra e 3 que este pagamento tirou antes: sem os dele o saldo é 5
    const movements = [
      { itemId: 'pla', type: 'in', quantity: 5, unitCost: 2 },
      { itemId: 'pla', type: 'out', quantity: 3, unitCost: 2, paymentId: 'pay-1' },
    ];
    const { itemRepository, stockRepository } = repos([item({ id: 'pla' })], movements);
    const effects = await derivePaymentEffects(
      'co',
      'receive',
      [{ itemId: 'pla', quantity: 5, unitPrice: 9 }],
      itemRepository,
      stockRepository,
      'pay-1',
    );
    expect(effects.stockMovements).toEqual([{ itemId: 'pla', type: 'out', quantity: 5, unitCost: 2 }]);
    // Sem ignorar, o saldo era 2 e não chegava
    await expect(
      derivePaymentEffects('co', 'receive', [{ itemId: 'pla', quantity: 5, unitPrice: 9 }], itemRepository, stockRepository),
    ).rejects.toThrow(BadRequestException);
  });
});
