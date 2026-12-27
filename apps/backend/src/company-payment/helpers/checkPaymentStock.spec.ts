import { BadRequestException } from '@nestjs/common';
import { checkPaymentStock } from './checkPaymentStock';

let seq = 0;
const movement = (
  type: string,
  quantity: number,
  unitCost: number | null,
  day: string,
  paymentId: string | null = null,
  itemId = 'pla',
) =>
  ({
    id: `m${(seq += 1)}`,
    companyId: 'co',
    itemId,
    type,
    quantity,
    unitCost,
    sourceType: paymentId ? 'payment' : 'manual',
    paymentId,
    occurredAt: new Date(`${day}T00:00:00Z`),
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, seq)),
    note: null,
    item: { id: itemId, name: 'PLA', stockUnit: 'g' },
  }) as never;

const now = new Date('2030-01-01T00:00:00Z');
const day = (value: string) => new Date(`${value}T00:00:00Z`);

describe('checkPaymentStock', () => {
  it('uma venda sai com o médio ponderado móvel do dia dela', () => {
    // 10 a 2 €, saem 8, entram 2 a 4 € → médio 3 € a 5; a entrada de 20 a 10 € de dia 8 não conta
    const current = [
      movement('in', 10, 2, '2026-01-01'),
      movement('out', 8, 2, '2026-01-02'),
      movement('in', 2, 4, '2026-01-03'),
      movement('in', 20, 10, '2026-01-08'),
    ];
    const add = [
      {
        itemId: 'pla',
        type: 'out',
        quantity: 3,
        unitCost: null as number | null,
      },
    ];
    checkPaymentStock(current, {
      paymentId: 'sale',
      add,
      addAt: day('2026-01-05'),
      now,
    });
    expect(add[0].unitCost).toBe(3);
  });

  it('não vende o que uma saída de depois já gastou (venda com data para trás)', () => {
    const current = [
      movement('in', 10, 2, '2026-01-01'),
      movement('out', 8, 2, '2026-01-10'),
    ];
    const add = [{ itemId: 'pla', type: 'out', quantity: 5, unitCost: null }];
    expect(() =>
      checkPaymentStock(current, {
        paymentId: 'sale',
        add,
        addAt: day('2026-01-05'),
        now,
      }),
    ).toThrow('Só tens 2 g de "PLA" e estás a tirar 5 g');
  });

  it('duas linhas do mesmo item contam juntas e um item sem movimentos tem nome', () => {
    const add = [
      { itemId: 'abs', type: 'out', quantity: 1, unitCost: null },
      { itemId: 'abs', type: 'out', quantity: 1, unitCost: null },
    ];
    expect(() =>
      checkPaymentStock([], {
        paymentId: 'sale',
        add,
        addAt: day('2026-01-05'),
        now,
        items: { abs: { name: 'ABS', stockUnit: null } },
      }),
    ).toThrow('Não há stock de "ABS" para tirar');
  });

  it('tirar uma compra recusa se o stock dela já foi gasto nalgum dia', () => {
    const current = [
      movement('in', 10, 2, '2026-01-01', 'buy'),
      movement('out', 6, 2, '2026-01-03'),
      movement('in', 10, 2, '2026-01-09'),
    ];
    expect(() =>
      checkPaymentStock(current, { paymentId: 'buy', removeOwn: true, now }),
    ).toThrow(BadRequestException);
    expect(() =>
      checkPaymentStock(current, { paymentId: 'buy', removeOwn: true, now }),
    ).toThrow('Sem esta compra, "PLA" ficava a -6 g a 2026-01-03');
  });

  it('tirar uma compra cujo stock ninguém gastou passa', () => {
    const current = [
      movement('in', 10, 2, '2026-01-01'),
      movement('in', 5, 2, '2026-01-02', 'buy'),
      movement('out', 10, 2, '2026-01-03'),
    ];
    expect(() =>
      checkPaymentStock(current, { paymentId: 'buy', removeOwn: true, now }),
    ).not.toThrow();
  });

  it('mudar a data de uma compra para depois de uma saída que dependia dela recusa', () => {
    const current = [
      movement('in', 5, 2, '2026-01-01', 'buy'),
      movement('out', 5, 2, '2026-01-03'),
    ];
    expect(() =>
      checkPaymentStock(current, {
        paymentId: 'buy',
        moveOwnTo: day('2026-01-04'),
        now,
      }),
    ).toThrow('Com esta data, "PLA" ficava a -5 g a 2026-01-03');
    expect(() =>
      checkPaymentStock(current, {
        paymentId: 'buy',
        moveOwnTo: day('2026-01-02'),
        now,
      }),
    ).not.toThrow();
  });

  it('os outros itens não contam', () => {
    const current = [
      movement('in', 10, 2, '2026-01-01'),
      movement('out', 50, 1, '2026-01-02', null, 'other'),
    ];
    const add = [{ itemId: 'pla', type: 'out', quantity: 10, unitCost: null }];
    expect(() =>
      checkPaymentStock(current, {
        paymentId: 'sale',
        add,
        addAt: day('2026-01-05'),
        now,
      }),
    ).not.toThrow();
  });
});
