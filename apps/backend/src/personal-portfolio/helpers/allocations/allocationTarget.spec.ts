import { allocationTarget, pairKey, type AllocationRow } from './allocationTarget';

const fallback = (row: AllocationRow) => (row.kind === 'buy' || row.kind === 'sell' ? 'invest' : `cash-${row.currencyId}`);
const row = (over: Partial<AllocationRow>): AllocationRow => ({
  assetId: 'ko',
  currencyId: 'eur',
  kind: 'buy',
  allocationPinned: false,
  portfolioId: 'invest',
  asset: { subClass: 'stock' },
  ...over,
});
const none = { assets: new Map<string, string>(), currencies: new Map<string, string>() };

describe('allocationTarget', () => {
  it('sem escolhas fica no da corretora', () => {
    expect(allocationTarget(row({}), none, fallback)).toBe('invest');
    expect(allocationTarget(row({ kind: 'transfer_out' }), none, fallback)).toBe('cash-eur');
  });

  it('o ativo leva a compra, a perna de dinheiro e os dividendos', () => {
    const choices = { assets: new Map([['ko', 'div']]), currencies: new Map([['eur', 'cash']]) };
    expect(allocationTarget(row({}), choices, fallback)).toBe('div');
    expect(allocationTarget(row({ kind: 'transfer_out' }), choices, fallback)).toBe('div');
    expect(allocationTarget(row({ kind: 'dividend' }), choices, fallback)).toBe('div');
  });

  it('a moeda leva o dinheiro, não as posições de outros ativos', () => {
    const choices = { assets: new Map<string, string>(), currencies: new Map([['eur', 'cash']]) };
    expect(allocationTarget(row({}), choices, fallback)).toBe('invest');
    expect(allocationTarget(row({ kind: 'transfer_out' }), choices, fallback)).toBe('cash');
    expect(allocationTarget(row({ assetId: 'eurcash', kind: 'deposit', asset: { subClass: 'cash' } }), choices, fallback)).toBe('cash');
  });

  it('a escolhida à mão não sai do sítio', () => {
    const choices = { assets: new Map([['ko', 'div']]), currencies: new Map<string, string>() };
    expect(allocationTarget(row({ allocationPinned: true, portfolioId: 'other' }), choices, fallback)).toBe('other');
  });

  it('a compra e a perna de dinheiro têm a mesma chave', () => {
    expect(pairKey('order:12:cash')).toBe('order:12');
    expect(pairKey('order:12')).toBe('order:12');
    expect(pairKey('dividend:ab:cash')).toBe('dividend:ab:cash');
    expect(pairKey('trade:7:quote')).toBe('trade:7');
    expect(pairKey('trade:7:fee')).toBe('trade:7');
    expect(pairKey('withdrawal:w:fee')).toBe('withdrawal:w');
    expect(pairKey('deposit:tx:0')).toBe('deposit:tx:0');
    // Conta unificada: as pernas de um negócio do spot no livro
    expect(pairKey('ledger:1_BTCUSDT_99_0', 'TRADE')).toBe('ledger:1_BTCUSDT_99');
    expect(pairKey('ledger:1_BTCUSDT_99_1', 'TRADE')).toBe('ledger:1_BTCUSDT_99');
    expect(pairKey('ledger:1_x_2', 'AIRDROP')).toBe('ledger:1_x_2');
  });
});
