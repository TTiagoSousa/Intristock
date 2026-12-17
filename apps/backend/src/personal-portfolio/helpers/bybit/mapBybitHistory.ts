import type {
  BybitConvert,
  BybitDeposit,
  BybitExecution,
  BybitFundingRecord,
  BybitInternalDeposit,
  BybitLedgerRow,
  BybitWithdrawal,
} from './bybitClient';

/**
 * Um movimento de uma moeda na conta da Bybit, antes de ter preço:
 * - `in` / `out`: entrou ou saiu de fora (um depósito, um levantamento) — dinheiro novo;
 * - `buy` / `sell`: uma perna de um negócio (a moeda que se recebe e a que se dá);
 * - `fee` / `income`: o que tira ou junta quantidade sem dinheiro (uma comissão; um airdrop,
 *   um bónus, o resultado dos futuros, juros): custo ou ganho;
 * - `cash_out` / `cash_in`: dinheiro (euros…) que sai ou entra numa conversão para cripto.
 * A quantidade vem sempre positiva; o `kind` diz o sentido.
 */
export interface BybitMovement {
  externalId: string;
  externalType: string;
  coin: string;
  kind: 'in' | 'out' | 'buy' | 'sell' | 'fee' | 'income' | 'cash_out' | 'cash_in';
  quantity: number;
  at: number;
  /**
   * O valor de uma perna: `quoteQuantity` de `quote` (a moeda cotada de um negócio, ou a
   * própria moeda numa conversão). Com `fiat`, o valor é já nessa moeda (os euros pagos).
   */
  trade?: { quote: string; quoteQuantity: number; fiat?: boolean };
}

// As moedas que são dinheiro (não cripto): numa conversão de euros para USDC, os euros
export const FIAT = ['EUR', 'USD', 'GBP', 'BRL', 'PLN', 'TRY', 'AED', 'KZT', 'CHF', 'CZK', 'HUF', 'RON', 'BGN', 'SEK', 'NOK', 'DKK', 'AUD', 'CAD', 'JPY', 'IDR', 'ARS', 'MXN', 'UAH', 'GEL'];

const toNumber = (value: string | number | undefined) => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};

// Sem o ruído das contas em vírgula flutuante (0,1 − 0,0001), longe das casas das moedas
const clean = (value: number) => Math.round(value * 1e12) / 1e12;

// Os tempos da Bybit vêm em ms em texto; uns poucos (os depósitos internos) em segundos
const toMs = (value: string) => {
  const number = Number(value);
  return number < 1e12 ? number * 1000 : number;
};

// O depósito pela rede acabou (3, ou 70012: continuou depois de uma revisão); o interno (2)
const DEPOSIT_DONE = [3, 70012];
const INTERNAL_DONE = 2;

export function mapBybitDeposit(deposit: BybitDeposit): BybitMovement | null {
  const quantity = toNumber(deposit.amount);
  if (!DEPOSIT_DONE.includes(deposit.status) || quantity <= 0) return null;
  return {
    externalId: `deposit:${deposit.id || `${deposit.txID}:${deposit.txIndex ?? ''}`}`,
    externalType: 'DEPOSIT',
    coin: deposit.coin,
    kind: 'in',
    quantity,
    at: toMs(deposit.successAt),
  };
}

export function mapBybitInternalDeposit(deposit: BybitInternalDeposit): BybitMovement | null {
  const quantity = toNumber(deposit.amount);
  if (deposit.status !== INTERNAL_DONE || quantity <= 0) return null;
  return {
    externalId: `deposit:internal:${deposit.id}`,
    externalType: 'DEPOSIT_INTERNAL',
    coin: deposit.coin,
    kind: 'in',
    quantity,
    at: toMs(deposit.createdTime),
  };
}

/** Um levantamento acabado: o que saiu e, à parte, a comissão da rede. */
export function mapBybitWithdrawal(withdrawal: BybitWithdrawal): BybitMovement[] {
  if (withdrawal.status !== 'success' && withdrawal.status !== 'BlockchainConfirmed') return [];
  const at = toMs(withdrawal.updateTime || withdrawal.createTime);
  const movements: BybitMovement[] = [];
  const quantity = toNumber(withdrawal.amount);
  if (quantity > 0)
    movements.push({
      externalId: `withdrawal:${withdrawal.withdrawId}`,
      externalType: 'WITHDRAWAL',
      coin: withdrawal.coin,
      kind: 'out',
      quantity,
      at,
    });
  const fee = toNumber(withdrawal.withdrawFee);
  if (fee > 0)
    movements.push({
      externalId: `withdrawal:${withdrawal.withdrawId}:fee`,
      externalType: 'WITHDRAWAL_FEE',
      coin: withdrawal.coin,
      kind: 'fee',
      quantity: fee,
      at,
    });
  return movements;
}

// O que no livro da conta unificada só muda a moeda de sítio (para o financiamento, para o
// Earn e de volta, empréstimos): a moeda continua da pessoa, por isso não entra
const LEDGER_SKIP = new Set([
  'TRANSFER_IN',
  'TRANSFER_OUT',
  'BONUS_TRANSFER_IN',
  'BONUS_TRANSFER_OUT',
  'BORROW',
  'REPAY',
  'CONVERT',
  'LOANS_BORROW_FUNDS',
  'LOANS_PLEDGE_ASSET',
  'FLOATING_TO_FIXED_BORROW',
  'FLOATING_TO_FIXED_REPAY',
  'BYUSDT_MINT',
  'BYUSDT_REDEMPTION',
  'FIXED_SAVING_PRINCIPAL_REDEMPTION',
]);
const isLedgerMove = (type: string) =>
  LEDGER_SKIP.has(type) ||
  (type !== 'FEE_REFUND' && /_(SUBSCRIPTION|REDEMPTION|REFUND)$/.test(type) && !type.startsWith('STOCK_') && !type.startsWith('EARNING_')) ||
  /^(PEF_TRANSFER|CUSTODY_)/.test(type);
// O que troca uma moeda por outra (as duas pernas, com o valor da cotada)
const LEDGER_TRADES = new Set([
  'CURRENCY_BUY',
  'CURRENCY_SELL',
  'SPOT_REPAYMENT_BUY',
  'SPOT_REPAYMENT_SELL',
  'EARNING_REDEMPTION_BUY',
  'EARNING_REDEMPTION_SELL',
  'STOCK_TRADE_BUY',
  'STOCK_TRADE_SELL',
]);

// O negócio de uma linha do livro: o id sem a perna (`<conta>_<…>_<negócio>_<perna>`)
export const ledgerTradeKey = (row: Pick<BybitLedgerRow, 'id'>) => row.id.replace(/_[^_]*$/, '');

/**
 * Quanto se deu ou recebeu da cotada em cada negócio do spot (a perna dela, já com a comissão
 * quando é cobrada nela), pelo negócio: a perna da base vale isso, para a comissão cobrada
 * na base (numa compra, recebe-se menos) entrar no custo e não se perder.
 */
export function ledgerQuoteLegs(rows: BybitLedgerRow[], pairs: Map<string, { base: string; quote: string }>) {
  const legs = new Map<string, number>();
  for (const row of rows) {
    if (row.type !== 'TRADE' || (row.category ?? 'spot') !== 'spot' || !row.symbol) continue;
    const pair = pairs.get(row.symbol);
    const change = toNumber(row.change);
    if (pair && row.currency === pair.quote && change) legs.set(ledgerTradeKey(row), Math.abs(change));
  }
  return legs;
}

/**
 * Uma linha do livro da conta unificada (a fonte de tudo o que lá muda):
 * - um negócio do spot é uma perna (a moeda que entra ou sai, já sem a comissão), com o valor
 *   do que saiu ou entrou da cotada nesse negócio (`quoteLegs`; sem ela, pelo preço do negócio);
 * - as conversões (`CURRENCY_BUY/SELL`…) são pernas com o valor da própria moeda;
 * - o resto que mexe no saldo (o resultado e o funding dos futuros, airdrops, bónus, juros,
 *   comissões devolvidas, tipos novos) é ganho ou custo;
 * - o que só muda a moeda de sítio fica de fora (nulo).
 */
export function mapBybitLedgerRow(
  row: BybitLedgerRow,
  pairs: Map<string, { base: string; quote: string }>,
  quoteLegs?: Map<string, number>,
): BybitMovement | null {
  const change = toNumber(row.change);
  if (!change || isLedgerMove(row.type)) return null;
  const base = {
    externalId: `ledger:${row.id}`,
    externalType: row.type,
    coin: row.currency,
    quantity: Math.abs(change),
    at: Number(row.transactionTime),
  };
  if (row.type === 'TRADE' && (row.category ?? 'spot') === 'spot') {
    const pair = row.symbol ? pairs.get(row.symbol) : undefined;
    const price = toNumber(row.tradePrice);
    const kind = change > 0 ? 'buy' : 'sell';
    // A base vale o que se deu (ou recebeu) da cotada; sem essa perna, a quantidade × o preço.
    // A cotada vale ela própria
    if (pair && row.currency === pair.base) {
      const paid = quoteLegs?.get(ledgerTradeKey(row));
      if (paid) return { ...base, kind, trade: { quote: pair.quote, quoteQuantity: paid } };
      if (price > 0) return { ...base, kind, trade: { quote: pair.quote, quoteQuantity: clean(Math.abs(change) * price) } };
    }
    return { ...base, kind, trade: { quote: row.currency, quoteQuantity: Math.abs(change) } };
  }
  if (LEDGER_TRADES.has(row.type))
    return { ...base, kind: change > 0 ? 'buy' : 'sell', trade: { quote: row.currency, quoteQuantity: Math.abs(change) } };
  return { ...base, kind: change > 0 ? 'income' : 'fee' };
}

// As linhas do histórico do financiamento que só lá estão: a compra (e a venda) de cripto com
// cartão ou com euros. Os depósitos, os levantamentos, as conversões e as transferências já
// vêm das rotas deles
const FUNDING_FIAT = 'fundingAccountRecordFiat';

/** Uma compra de cripto com cartão ou euros (ou uma venda para lá): entra ou sai de fora. */
export function mapBybitFundingRecord(record: BybitFundingRecord): BybitMovement | null {
  if (record.showBusiType !== FUNDING_FIAT || FIAT.includes(record.currency)) return null;
  const quantity = toNumber(record.txnAmt);
  if (quantity <= 0) return null;
  const at = toMs(record.createTime);
  return {
    externalId: `funding:${record.currcCursor || `${at}:${record.currency}:${record.ioDirection}:${record.txnAmt}`}`,
    externalType: record.description ? `FIAT:${record.description}` : 'FIAT',
    coin: record.currency,
    kind: record.ioDirection === 'O' ? 'out' : 'in',
    quantity,
    at,
  };
}

// As conversões que a conta unificada já tem no livro (as da conta de financiamento não)
const UTA_CONVERTS = ['eb_convert_uta'];

/**
 * Uma conversão acabada da conta de financiamento (as da unificada já estão no livro):
 * - de dinheiro (euros) para cripto: a cripto comprada com o valor pago nessa moeda e os
 *   euros que saem (o acerto do saldo põe a entrada deles, se não houver outra);
 * - de cripto para dinheiro, ao contrário;
 * - entre duas cripto, as duas pernas com o valor da que sai.
 */
export function mapBybitConvert(convert: BybitConvert): BybitMovement[] {
  if (convert.exchangeStatus !== 'success' || UTA_CONVERTS.includes(convert.accountType)) return [];
  const fromAmount = toNumber(convert.fromAmount);
  const toAmount = toNumber(convert.toAmount);
  if (fromAmount <= 0 || toAmount <= 0) return [];
  const at = Number(convert.createdAt);
  const id = `convert:${convert.exchangeTxId}`;
  const fromFiat = FIAT.includes(convert.fromCoin);
  const toFiat = FIAT.includes(convert.toCoin);
  const value = { quote: convert.fromCoin, quoteQuantity: fromAmount, fiat: fromFiat };
  if (fromFiat && toFiat) return [];
  if (fromFiat)
    return [
      { externalId: id, externalType: 'CONVERT_FIAT', coin: convert.toCoin, kind: 'buy', quantity: toAmount, at, trade: value },
      { externalId: `${id}:quote`, externalType: 'CONVERT_FIAT', coin: convert.fromCoin, kind: 'cash_out', quantity: fromAmount, at },
    ];
  if (toFiat)
    return [
      {
        externalId: id,
        externalType: 'CONVERT_FIAT',
        coin: convert.fromCoin,
        kind: 'sell',
        quantity: fromAmount,
        at,
        trade: { quote: convert.toCoin, quoteQuantity: toAmount, fiat: true },
      },
      { externalId: `${id}:quote`, externalType: 'CONVERT_FIAT', coin: convert.toCoin, kind: 'cash_in', quantity: toAmount, at },
    ];
  return [
    { externalId: id, externalType: 'CONVERT', coin: convert.toCoin, kind: 'buy', quantity: toAmount, at, trade: value },
    { externalId: `${id}:quote`, externalType: 'CONVERT', coin: convert.fromCoin, kind: 'sell', quantity: fromAmount, at, trade: value },
  ];
}

/**
 * Um negócio do spot em duas pernas (a base e a cotada), com a comissão descontada na
 * moeda em que foi cobrada: na que se recebe, recebe-se menos; na que se dá, dá-se mais;
 * numa terceira moeda (um desconto noutra moeda), uma linha de comissão à parte. Um par
 * que não se conhece (sem a base e a cotada) fica de fora.
 */
export function mapBybitExecution(
  execution: BybitExecution,
  pairs: Map<string, { base: string; quote: string }>,
): BybitMovement[] {
  // Só os negócios (não as liquidações nem os ajustes de outras categorias)
  if (execution.execType && execution.execType !== 'Trade') return [];
  const pair = pairs.get(execution.symbol);
  if (!pair) return [];
  const quantity = toNumber(execution.execQty);
  const value = toNumber(execution.execValue);
  if (quantity <= 0 || value <= 0) return [];

  const buy = execution.side === 'Buy';
  // Sem a moeda da comissão: na compra a Bybit cobra na base, na venda na cotada
  const fee = toNumber(execution.execFee);
  const feeCoin = execution.feeCurrency || (buy ? pair.base : pair.quote);
  // Quanto de cada moeda entra (+) ou sai (−)
  let base = buy ? quantity : -quantity;
  let quote = buy ? -value : value;
  if (feeCoin === pair.base) base = clean(base - fee);
  else if (feeCoin === pair.quote) quote = clean(quote - fee);

  const at = Number(execution.execTime);
  const trade = { quote: pair.quote, quoteQuantity: Math.abs(quote) };
  const leg = (coin: string, delta: number, suffix: string): BybitMovement | null =>
    delta === 0
      ? null
      : {
          externalId: `trade:${execution.execId}${suffix}`,
          externalType: `TRADE_${buy ? 'BUY' : 'SELL'}`,
          coin,
          kind: delta > 0 ? 'buy' : 'sell',
          quantity: Math.abs(delta),
          at,
          trade,
        };
  const movements = [leg(pair.base, base, ''), leg(pair.quote, quote, ':quote')].filter(
    (movement): movement is BybitMovement => movement !== null,
  );
  if (fee > 0 && feeCoin !== pair.base && feeCoin !== pair.quote)
    movements.push({
      externalId: `trade:${execution.execId}:fee`,
      externalType: 'TRADE_FEE',
      coin: feeCoin,
      kind: 'fee',
      quantity: fee,
      at,
    });
  return movements;
}
