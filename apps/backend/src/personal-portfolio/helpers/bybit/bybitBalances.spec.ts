import { balanceDiffs, ledgerQuantities } from './bybitBalances';

describe('bybitBalances', () => {
  it('soma as linhas de cada moeda pelo tipo', () => {
    const ledger = ledgerQuantities([
      { kind: 'buy', quantity: 1, ticker: 'btc' },
      { kind: 'sell', quantity: 0.3, ticker: 'BTC' },
      { kind: 'adjust', quantity: -0.1, ticker: 'BTC' },
      { kind: 'deposit', quantity: 100, ticker: 'USD' },
      { kind: 'buy', quantity: 5, ticker: null },
      { kind: 'deposit', quantity: 50, ticker: 'EUR', cash: true },
      { kind: 'transfer_out', quantity: 50, ticker: 'EUR', cash: true },
      { kind: 'deposit', quantity: 10, ticker: 'GBP', cash: true },
    ]);
    expect(ledger.get('BTC')).toBe(0.6);
    expect(ledger.has('USD')).toBe(false);
    expect(ledger.get('EUR')).toBe(0);
    expect(ledger.get('GBP')).toBe(10);
  });

  it('dá o que falta e o que sobra, sem os arredondamentos', () => {
    const ledger = new Map([
      ['BTC', 0.6],
      ['ETH', 2],
      ['USDT', 1000],
    ]);
    const balances = new Map([
      ['BTC', 0.60000000000001],
      ['ETH', 1.5],
      ['SOL', 3],
      ['USDT', 1000.000000000001],
    ]);
    expect(balanceDiffs(ledger, balances)).toEqual([
      { coin: 'ETH', diff: -0.5 },
      { coin: 'SOL', diff: 3 },
    ]);
  });

  it('uma diferença na última casa da Bybit (1 satoshi) conta', () => {
    expect(balanceDiffs(new Map([['BTC', 0.00114514]]), new Map([['BTC', 0.00114513]]))).toEqual([{ coin: 'BTC', diff: -0.00000001 }]);
  });

  it('uma moeda vendida toda que já não aparece no saldo fica a zero', () => {
    expect(balanceDiffs(new Map([['DOGE', 10]]), new Map())).toEqual([{ coin: 'DOGE', diff: -10 }]);
  });
});
