import {
  ledgerQuoteLegs,
  mapBybitConvert,
  mapBybitDeposit,
  mapBybitExecution,
  mapBybitFundingRecord,
  mapBybitInternalDeposit,
  mapBybitLedgerRow,
  mapBybitWithdrawal,
} from './mapBybitHistory';

const pairs = new Map([
  ['BTCUSDT', { base: 'BTC', quote: 'USDT' }],
  ['ETHBTC', { base: 'ETH', quote: 'BTC' }],
]);

const execution = (overrides: Record<string, string>) => ({
  symbol: 'BTCUSDT',
  side: 'Buy' as 'Buy' | 'Sell',
  execId: 'e1',
  execPrice: '50000',
  execQty: '0.1',
  execValue: '5000',
  execFee: '0.0001',
  feeCurrency: 'BTC',
  execType: 'Trade',
  execTime: '1700000000000',
  ...overrides,
});

describe('mapBybitHistory', () => {
  it('só os depósitos acabados, com o id ou o da transação', () => {
    const done = { coin: 'BTC', amount: '0.5', txID: 'tx', txIndex: '0', status: 3, successAt: '1700000000000' };
    expect(mapBybitDeposit(done)).toEqual({
      externalId: 'deposit:tx:0',
      externalType: 'DEPOSIT',
      coin: 'BTC',
      kind: 'in',
      quantity: 0.5,
      at: 1700000000000,
    });
    expect(mapBybitDeposit({ ...done, id: '77' })?.externalId).toBe('deposit:77');
    expect(mapBybitDeposit({ ...done, status: 1 })).toBeNull();
    expect(mapBybitDeposit({ ...done, amount: '0' })).toBeNull();
  });

  it('o depósito interno em segundos passa a ms', () => {
    const movement = mapBybitInternalDeposit({ id: '9', coin: 'USDT', amount: '100', status: 2, createdTime: '1700000000' });
    expect(movement?.at).toBe(1700000000000);
    expect(movement?.externalId).toBe('deposit:internal:9');
  });

  it('o levantamento e a comissão da rede à parte', () => {
    const movements = mapBybitWithdrawal({
      withdrawId: 'w1',
      coin: 'USDT',
      amount: '100',
      withdrawFee: '1',
      status: 'success',
      createTime: '1700000000000',
      updateTime: '1700000100000',
    });
    expect(movements.map((m) => [m.externalId, m.kind, m.quantity, m.at])).toEqual([
      ['withdrawal:w1', 'out', 100, 1700000100000],
      ['withdrawal:w1:fee', 'fee', 1, 1700000100000],
    ]);
    expect(
      mapBybitWithdrawal({ withdrawId: 'w2', coin: 'USDT', amount: '5', withdrawFee: '0', status: 'Pending', createTime: '1', updateTime: '1' }),
    ).toEqual([]);
  });

  it('uma compra com a comissão na base recebe menos', () => {
    const [base, quote] = mapBybitExecution(execution({}), pairs);
    expect([base.coin, base.kind, base.quantity, base.externalId]).toEqual(['BTC', 'buy', 0.0999, 'trade:e1']);
    expect([quote.coin, quote.kind, quote.quantity, quote.externalId]).toEqual(['USDT', 'sell', 5000, 'trade:e1:quote']);
    expect(base.trade).toEqual({ quote: 'USDT', quoteQuantity: 5000 });
  });

  it('uma venda com a comissão na cotada recebe menos dela', () => {
    const [base, quote] = mapBybitExecution(execution({ side: 'Sell', execFee: '5', feeCurrency: 'USDT' }), pairs);
    expect([base.kind, base.quantity]).toEqual(['sell', 0.1]);
    expect([quote.kind, quote.quantity]).toEqual(['buy', 4995]);
    expect(base.trade?.quoteQuantity).toBe(4995);
  });

  it('sem a moeda da comissão: na compra a base, na venda a cotada', () => {
    const [buyBase] = mapBybitExecution(execution({ feeCurrency: '' }), pairs);
    expect(buyBase.quantity).toBeCloseTo(0.0999);
    const [, sellQuote] = mapBybitExecution(execution({ side: 'Sell', feeCurrency: '', execFee: '2' }), pairs);
    expect(sellQuote.quantity).toBe(4998);
  });

  it('a comissão numa terceira moeda é uma linha à parte', () => {
    const movements = mapBybitExecution(execution({ feeCurrency: 'MNT', execFee: '3' }), pairs);
    expect(movements.map((m) => [m.coin, m.kind, m.quantity, m.externalId])).toEqual([
      ['BTC', 'buy', 0.1, 'trade:e1'],
      ['USDT', 'sell', 5000, 'trade:e1:quote'],
      ['MNT', 'fee', 3, 'trade:e1:fee'],
    ]);
  });

  it('o livro: um negócio do spot tem o valor pelo preço na cotada', () => {
    const row = { id: '1', category: 'spot', symbol: 'BTCUSDT', type: 'TRADE', currency: 'BTC', change: '0.0999', tradePrice: '50000', transactionTime: '1700000000000' };
    expect(mapBybitLedgerRow(row, pairs)).toEqual({
      externalId: 'ledger:1',
      externalType: 'TRADE',
      coin: 'BTC',
      kind: 'buy',
      quantity: 0.0999,
      at: 1700000000000,
      trade: { quote: 'USDT', quoteQuantity: 4995 },
    });
    const quote = mapBybitLedgerRow({ ...row, id: '2', currency: 'USDT', change: '-5000' }, pairs);
    expect([quote?.kind, quote?.quantity, quote?.trade]).toEqual(['sell', 5000, { quote: 'USDT', quoteQuantity: 5000 }]);
  });

  it('o livro: os futuros, os airdrops e os juros são ganho ou custo; as transferências ficam de fora', () => {
    const row = (type: string, change: string, category = 'linear') => ({ id: type, category, type, currency: 'USDT', change, transactionTime: '1' });
    expect(mapBybitLedgerRow(row('SETTLEMENT', '-1.5'), pairs)?.kind).toBe('fee');
    expect(mapBybitLedgerRow(row('TRADE', '12'), pairs)?.kind).toBe('income');
    expect(mapBybitLedgerRow(row('AIRDROP', '3', 'spot'), pairs)?.kind).toBe('income');
    expect(mapBybitLedgerRow(row('FEE_REFUND', '1', 'spot'), pairs)?.kind).toBe('income');
    expect(mapBybitLedgerRow(row('NOVO_TIPO', '1', 'spot'), pairs)?.kind).toBe('income');
    expect(mapBybitLedgerRow(row('CURRENCY_SELL', '-10', 'spot'), pairs)?.kind).toBe('sell');
    for (const skipped of ['TRANSFER_IN', 'TRANSFER_OUT', 'BORROW', 'FLEXIBLE_STAKING_SUBSCRIPTION', 'ONCHAINEARN_REDEMPTION', 'PEF_TRANSFER_IN'])
      expect(mapBybitLedgerRow(row(skipped, '5', 'spot'), pairs)).toBeNull();
    expect(mapBybitLedgerRow(row('AIRDROP', '0', 'spot'), pairs)).toBeNull();
  });

  it('uma conversão de euros para USDC: a compra pelo valor em euros e os euros que saem', () => {
    const convert = {
      accountType: 'funding_fiat',
      exchangeTxId: 'x1',
      fromCoin: 'EUR',
      fromAmount: '50',
      toCoin: 'USDC',
      toAmount: '53.4642',
      exchangeStatus: 'success',
      createdAt: '1700000000000',
    };
    expect(mapBybitConvert(convert).map((m) => [m.externalId, m.coin, m.kind, m.quantity, m.trade])).toEqual([
      ['convert:x1', 'USDC', 'buy', 53.4642, { quote: 'EUR', quoteQuantity: 50, fiat: true }],
      ['convert:x1:quote', 'EUR', 'cash_out', 50, undefined],
    ]);
    expect(mapBybitConvert({ ...convert, accountType: 'eb_convert_uta' })).toEqual([]);
    expect(mapBybitConvert({ ...convert, exchangeStatus: 'failure' })).toEqual([]);
    const crypto = mapBybitConvert({ ...convert, fromCoin: 'USDT', toCoin: 'BTC', fromAmount: '100', toAmount: '0.002' });
    expect(crypto.map((m) => [m.coin, m.kind, m.trade?.quote])).toEqual([
      ['BTC', 'buy', 'USDT'],
      ['USDT', 'sell', 'USDT'],
    ]);
  });

  it('um par desconhecido ou que não é negócio fica de fora', () => {
    expect(mapBybitExecution(execution({ symbol: 'XYZUSDT' }), pairs)).toEqual([]);
    expect(mapBybitExecution(execution({ execType: 'Funding' }), pairs)).toEqual([]);
  });

  it('no livro, a base de um negócio vale o que saiu da cotada (com a comissão cobrada na base)', () => {
    const usdc = new Map([['BTCUSDC', { base: 'BTC', quote: 'USDC' }]]);
    const leg = (id: string, currency: string, change: string) => ({
      id,
      type: 'TRADE',
      category: 'spot',
      symbol: 'BTCUSDC',
      currency,
      change,
      tradePrice: '46562.6',
      transactionTime: '1796649688591',
    });
    const rows = [leg('591785520_80301_22077476375_0', 'USDC', '-33.1060086'), leg('591785520_80301_22077476375_1', 'BTC', '0.00070923')];
    const legs = ledgerQuoteLegs(rows, usdc);
    expect(mapBybitLedgerRow(rows[1], usdc, legs)?.trade).toEqual({ quote: 'USDC', quoteQuantity: 33.1060086 });
    // Sem a perna da cotada, a quantidade × o preço
    expect(mapBybitLedgerRow(rows[1], usdc)?.trade?.quoteQuantity).toBeCloseTo(33.0236, 4);
  });

  it('do financiamento, só a compra (ou venda) de cripto com cartão ou euros', () => {
    const record = {
      currency: 'USDC',
      ioDirection: 'I',
      txnAmt: '53.4642',
      createTime: '1796649012',
      showBusiType: 'fundingAccountRecordFiat',
      description: 'fundingAccountRecordBuyCryptoCard',
      currcCursor: 'NjQ5NjgxMjk1Ng==',
    };
    expect(mapBybitFundingRecord(record)).toEqual({
      externalId: 'funding:NjQ5NjgxMjk1Ng==',
      externalType: 'FIAT:fundingAccountRecordBuyCryptoCard',
      coin: 'USDC',
      kind: 'in',
      quantity: 53.4642,
      at: 1796649012000,
    });
    expect(mapBybitFundingRecord({ ...record, ioDirection: 'O' })?.kind).toBe('out');
    expect(mapBybitFundingRecord({ ...record, showBusiType: 'fundingAccountRecordTransferOut' })).toBeNull();
    expect(mapBybitFundingRecord({ ...record, currency: 'EUR' })).toBeNull();
  });
});
