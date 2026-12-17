import { mapTrading212Cash } from './mapTrading212Cash';

const movement = (type: string, amount: number) => ({
  type,
  amount,
  currency: 'EUR',
  reference: 'ref-1',
  dateTime: '2026-11-20T10:00:00Z',
});

describe('mapTrading212Cash', () => {
  it.each<[string, number, { kind: string; amount: number } | null]>([
    // Depósitos e levantamentos: o valor positivo, o tipo diz o lado
    ['DEPOSIT', 100, { kind: 'deposit', amount: 100 }],
    ['WITHDRAW', -50, { kind: 'withdrawal', amount: 50 }],
    // Ao contrário entram como o outro
    ['DEPOSIT', -100, { kind: 'withdrawal', amount: 100 }],
    ['WITHDRAW', 50, { kind: 'deposit', amount: 50 }],
    // TRANSFER (e qualquer tipo desconhecido) pelo sinal
    ['TRANSFER', 200, { kind: 'deposit', amount: 200 }],
    ['TRANSFER', -200, { kind: 'withdrawal', amount: 200 }],
    ['SOMETHING_NEW', 5, { kind: 'deposit', amount: 5 }],
    // Juros e comissões continuam a ser ganho ou custo: com o sinal ao contrário o valor fica negativo
    ['INTEREST_ON_FREE_CASH', 0.42, { kind: 'interest', amount: 0.42 }],
    ['LENDING_INTEREST', 0.1, { kind: 'interest', amount: 0.1 }],
    ['INTEREST_ON_FREE_CASH', -0.2, { kind: 'interest', amount: -0.2 }],
    ['FEE', -1.5, { kind: 'fee', amount: 1.5 }],
    ['FEE', 1.5, { kind: 'fee', amount: -1.5 }],
    // Os de 0 (também os que arredondam a 0) não entram
    ['DEPOSIT', 0, null],
    ['FEE', 0.004, null],
    ['INTEREST_ON_FREE_CASH', -0.004, null],
  ])('%s %p', (type, amount, expected) => {
    expect(mapTrading212Cash(movement(type, amount))).toEqual(expected);
  });

  it('arredonda aos cêntimos', () => {
    expect(mapTrading212Cash(movement('DEPOSIT', 12.3456))).toEqual({ kind: 'deposit', amount: 12.35 });
    expect(mapTrading212Cash(movement('FEE', -0.256))).toEqual({ kind: 'fee', amount: 0.26 });
  });
});
