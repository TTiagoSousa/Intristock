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

const item = (over: Partial<FakeItem> & { id: string }): FakeItem => ({
  companyId: 'co',
  name: over.id,
  kind: 'stock',
  stockPerUnit: null,
  stockUnit: null,
  ...over,
});

const repos = (items: FakeItem[]) => {
  const byId = new Map(items.map((entry) => [entry.id, entry]));
  const itemRepository = { findById: jest.fn(async (id: string) => byId.get(id) ?? null) };
  return { itemRepository: itemRepository as never };
};

describe('derivePaymentEffects', () => {
  it('numa compra, um item de stock entra com a quantidade × o que traz cada unidade e o custo por unidade de stock', async () => {
    // 2 bobines de 20 € com 1000 g cada → 2000 g a 0,02 €/g
    const { itemRepository } = repos([item({ id: 'pla', stockPerUnit: 1000 })]);
    const effects = await derivePaymentEffects(
      'co',
      'pay',
      [{ itemId: 'pla', quantity: 2, unitPrice: 20 }],
      itemRepository,
    );
    expect(effects).toEqual({
      stockMovements: [{ itemId: 'pla', type: 'in', quantity: 2000, unitCost: 0.02 }],
      assets: [],
      stockItems: { pla: { name: 'pla', stockUnit: null } },
    });
  });

  it('o custo por unidade fica com 4 casas', async () => {
    // 20 / 1333 = 0,015003…
    const { itemRepository } = repos([item({ id: 'pla', stockPerUnit: 1333 })]);
    const { stockMovements } = await derivePaymentEffects(
      'co',
      'pay',
      [{ itemId: 'pla', quantity: 1, unitPrice: 20 }],
      itemRepository,
    );
    expect(stockMovements[0].unitCost).toBe(0.015);
  });

  it('sem stockPerUnit cada unidade comprada é uma de stock', async () => {
    const { itemRepository } = repos([item({ id: 'parafuso' })]);
    const { stockMovements } = await derivePaymentEffects(
      'co',
      'pay',
      [{ itemId: 'parafuso', quantity: 3, unitPrice: 0.5 }],
      itemRepository,
    );
    expect(stockMovements).toEqual([
      { itemId: 'parafuso', type: 'in', quantity: 3, unitCost: 0.5 },
    ]);
  });

  it('um ativo abre uma ficha por unidade, com o preço aos cêntimos', async () => {
    const { itemRepository } = repos([
      item({ id: 'printer', name: 'Impressora', kind: 'asset' }),
    ]);
    const { assets, stockMovements } = await derivePaymentEffects(
      'co',
      'pay',
      [{ itemId: 'printer', quantity: 2, unitPrice: 299.994 }],
      itemRepository,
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
    const { itemRepository } = repos([item({ id: 'luz', kind: 'expense' })]);
    expect(
      await derivePaymentEffects(
        'co',
        'pay',
        [{ itemId: 'luz', quantity: 1, unitPrice: 50 }],
        itemRepository,
      ),
    ).toEqual({ stockMovements: [], assets: [], stockItems: {} });
  });

  it('recusa um item que não existe ou de outra empresa', async () => {
    const { itemRepository } = repos([
      item({ id: 'other', companyId: 'outra' }),
    ]);
    await expect(
      derivePaymentEffects(
        'co',
        'pay',
        [{ itemId: 'nope', quantity: 1, unitPrice: 1 }],
        itemRepository,
      ),
    ).rejects.toThrow(BadRequestException);
    await expect(
      derivePaymentEffects(
        'co',
        'pay',
        [{ itemId: 'other', quantity: 1, unitPrice: 1 }],
        itemRepository,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('numa venda o stock sai sem custo (posto depois, com o stock trancado) e um ativo não abre ficha', async () => {
    const { itemRepository } = repos([
      item({ id: 'pla' }),
      item({ id: 'printer', kind: 'asset' }),
    ]);
    const effects = await derivePaymentEffects(
      'co',
      'receive',
      [
        { itemId: 'pla', quantity: 5, unitPrice: 9 },
        { itemId: 'printer', quantity: 1, unitPrice: 500 },
      ],
      itemRepository,
    );
    expect(effects.stockMovements).toEqual([
      { itemId: 'pla', type: 'out', quantity: 5, unitCost: null },
    ]);
    expect(effects.assets).toEqual([]);
    expect(effects.stockItems).toEqual({
      pla: { name: 'pla', stockUnit: null },
    });
  });
});
