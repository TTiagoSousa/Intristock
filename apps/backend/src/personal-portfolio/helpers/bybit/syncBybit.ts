import { decryptSecret, secretContext } from 'src/utils/crypto/secret-box';
import { BrokerConnection } from 'src/generated/prisma/client/client';
import { StockPriceService } from 'src/market-data/stock-price.service';
import { PrismaPersonalPortfolioRepository } from '../../repositories/prisma/prisma-personal-portfolio-repository';
import { ImportedTransactionData, PortfolioCurrency } from '../../repositories/personal-portfolio-repository';
import type { PrismaBrokerAllocationRepository } from '../../repositories/prisma/prisma-broker-allocation-repository';
import { applyBrokerAllocations } from '../allocations/applyBrokerAllocations';
import { IN_KIND } from '../portfolioLedger';
import { ensurePortfolio } from '../syncTrading212';
import {
  BybitCredentials,
  fetchBybitBalances,
  fetchBybitConverts,
  fetchBybitDeposits,
  fetchBybitExecutions,
  fetchBybitFundingHistory,
  fetchBybitInternalDeposits,
  fetchBybitKeyInfo,
  fetchBybitLedger,
  fetchBybitSpotPairs,
  fetchBybitWithdrawals,
} from './bybitClient';
import {
  BybitMovement,
  FIAT,
  mapBybitConvert,
  mapBybitDeposit,
  ledgerQuoteLegs,
  mapBybitExecution,
  mapBybitFundingRecord,
  mapBybitInternalDeposit,
  mapBybitLedgerRow,
  mapBybitWithdrawal,
} from './mapBybitHistory';
import { balanceDiffs, ledgerQuantities } from './bybitBalances';

type Connection = Pick<BrokerConnection, 'id' | 'userId' | 'platformId' | 'externalAccountId'>;

/** Os acertos com o saldo: `<conta>:opening:<moeda>` e `<conta>:balance:<moeda>:<instante>` (antes sem a conta). */
const ADJUST_ID = /^(?:[^:]+:)?(opening|balance):/;

/** Onde cada histórico já foi lido (ms), o servidor da chave e se o saldo de abertura já entrou. */

export type BybitCursors = {
  host?: string;
  start?: number;
  deposits?: number;
  internal?: number;
  withdrawals?: number;
  trades?: number;
  funding?: number;
  opened?: boolean;
};

const DAY_MS = 86_400_000;
// A Bybit só dá o livro e os negócios dos últimos 2 anos: o histórico começa aí, e o que já
// lá estava antes entra como saldo de abertura nesse dia
const HISTORY_DAYS = 729;
// Cada volta lê outra vez uns dias para trás (um depósito que só confirma mais tarde)
const OVERLAP_DAYS = 7;
// As janelas máximas de cada rota
const WINDOW_30 = 30 * DAY_MS - 1000;
const WINDOW_7 = 7 * DAY_MS - 1000;
// Uma chave que expira dentro destes dias fica com o aviso
const EXPIRY_WARN_DAYS = 14;

// As stablecoins do dólar valem um dólar
const STABLE_USD = ['USD', 'USDT', 'USDC', 'FDUSD', 'BUSD', 'DAI', 'TUSD', 'USDP', 'USDE', 'USD1', 'RLUSD', 'XUSD'];

const SPOT_NAME = 'Bybit - Conta';
export const bybitSpotExternalId = (account: string) => `${account}:spot`;

const isoDay = (ms: number) => new Date(`${new Date(ms).toISOString().slice(0, 10)}T00:00:00.000Z`);
const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

/** O portefólio da conta («Bybit - Conta»), só de leitura. */
export const ensureBybitPortfolio = (connection: Connection, repository: PrismaPersonalPortfolioRepository) =>
  ensurePortfolio(connection, bybitSpotExternalId(connection.externalAccountId), SPOT_NAME, repository);

export const bybitCredentials = (
  connection: Pick<BrokerConnection, 'userId' | 'externalAccountId' | 'apiKey' | 'apiSecret' | 'cursors'>,
): BybitCredentials => ({
  apiKey: decryptSecret(connection.apiKey, secretContext('broker_connection', `${connection.userId}:${connection.externalAccountId}`, 'apiKey')),
  apiSecret: decryptSecret(connection.apiSecret, secretContext('broker_connection', `${connection.userId}:${connection.externalAccountId}`, 'apiSecret')),
  host: (connection.cursors as BybitCursors | null)?.host,
});

/** Lê uma rota em janelas seguidas de `from` até `to`. */
async function inWindows<T>(from: number, to: number, size: number, fetch: (window: { startTime: number; endTime: number }) => Promise<T[]>) {
  const items: T[] = [];
  for (let start = from; start < to; start += size) items.push(...(await fetch({ startTime: start, endTime: Math.min(start + size, to) })));
  return items;
}

/**
 * Traz da Bybit o que é novo numa ligação, num só portefólio («Bybit - Conta»), com cada moeda como
 * um ativo cripto do catálogo (o USDT também, a 1 dólar):
 * - numa conta unificada, o livro dela (\`transaction-log\`): os negócios do spot e as
 *   conversões como compras e vendas (pelo preço do negócio), o resultado e o funding dos
 *   futuros, os airdrops, os bónus e os juros como ganho ou custo; o que só muda a moeda de
 *   sítio (para o financiamento, o Earn) fica de fora. Numa conta clássica, os negócios do spot;
 * - os depósitos e os levantamentos: entram e saem de fora (\`in_kind\`), com o valor da hora;
 * - as conversões da conta de financiamento: as de euros para cripto como uma compra com
 *   euros (os euros entram e saem, como no registo à mão com dinheiro novo);
 * - no fim, as quantidades acertam-se com o saldo de todas as contas (negociação,
 *   financiamento, Earn, robôs…): a primeira vez como saldo de abertura, depois como entrada
 *   ou saída de fora (uma compra com cartão que a API não mostra não pode parecer ganho).
 * Devolve quantas linhas entraram.
 */
export async function syncBybit(
  connectionId: string,
  repository: PrismaPersonalPortfolioRepository,
  stocks: StockPriceService,
  allocations: PrismaBrokerAllocationRepository,
) {
  const connection = await repository.findConnection(connectionId);
  if (!connection) return { imported: 0 };
  const credentials = bybitCredentials(connection);
  const usd = await repository.findCurrencyByCode('USD');
  if (!usd) throw new Error('O dólar (USD) não está nas moedas');
  const portfolio = await ensureBybitPortfolio(connection, repository);
  const key = await fetchBybitKeyInfo(credentials);
  const uta = key.uta !== 0;

  const uid = connection.externalAccountId;
  const cursors = (connection.cursors ?? {}) as BybitCursors;
  // O fim desta volta: o saldo lê-se primeiro, e os históricos só até aqui (um negócio
  // feito entretanto entra na volta seguinte, junto com o saldo que já o tem)
  const now = Date.now();
  const start = cursors.start ?? now - HISTORY_DAYS * DAY_MS;
  const from = (cursor?: number) => Math.max(start, (cursor ?? start) - OVERLAP_DAYS * DAY_MS);
  const balances = await fetchBybitBalances(credentials, uta);
  const pairs = await fetchBybitSpotPairs(credentials.host);

  const movements: BybitMovement[] = [];
  for (const deposit of await inWindows(from(cursors.deposits), now, WINDOW_30, (window) => fetchBybitDeposits(credentials, window))) {
    const movement = mapBybitDeposit(deposit);
    if (movement) movements.push(movement);
  }
  for (const deposit of await inWindows(from(cursors.internal), now, WINDOW_30, (window) => fetchBybitInternalDeposits(credentials, window))) {
    const movement = mapBybitInternalDeposit(deposit);
    if (movement) movements.push(movement);
  }
  for (const withdrawal of await inWindows(from(cursors.withdrawals), now, WINDOW_30, (window) => fetchBybitWithdrawals(credentials, window)))
    movements.push(...mapBybitWithdrawal(withdrawal));
  if (uta) {
    const ledgerRows = await inWindows(from(cursors.trades), now, WINDOW_7, (window) => fetchBybitLedger(credentials, window));
    // O que saiu (ou entrou) da cotada em cada negócio: o valor da perna da base, com a comissão
    const quoteLegs = ledgerQuoteLegs(ledgerRows, pairs);
    for (const row of ledgerRows) {
      const movement = mapBybitLedgerRow(row, pairs, quoteLegs);
      if (movement) movements.push(movement);
    }
  } else {
    for (const execution of await inWindows(from(cursors.trades), now, WINDOW_7, (window) => fetchBybitExecutions(credentials, window)))
      movements.push(...mapBybitExecution(execution, pairs));
  }
  // A cripto comprada com cartão ou com euros só está no histórico da conta de financiamento
  for (const record of await inWindows(from(cursors.funding), now, WINDOW_30, (window) => fetchBybitFundingHistory(credentials, window))) {
    const movement = mapBybitFundingRecord(record);
    if (movement) movements.push(movement);
  }
  // As conversões não têm filtro de tempo: lêem-se todas e as já importadas não entram outra vez
  for (const convert of await fetchBybitConverts(credentials))
    if (Number(convert.createdAt) >= start) movements.push(...mapBybitConvert(convert));

  // O ativo e o mercado do preço de cada moeda, procurados uma vez
  const coins = new Map<string, { assetId: string; instrumentId: string | null; market: { source: string; type: string; symbol: string } | null }>();
  const coinOf = async (coin: string) => {
    if (!coins.has(coin)) {
      const candidates: [string, string][] = [
        ['bybit', `${coin}USDT`],
        ['binance', `${coin}USDT`],
        ['coinbase', `${coin}-USD`],
        ['bybit', `${coin}USDC`],
        ['coinbase', `${coin}-USDT`],
      ];
      let found: Awaited<ReturnType<typeof repository.findInstrumentBySymbol>> = null;
      for (const [source, symbol] of candidates) {
        found = await repository.findInstrumentBySymbol(source, 'spot', symbol);
        if (found) break;
      }
      coins.set(
        coin,
        found
          ? { assetId: found.assetId, instrumentId: found.id, market: found }
          : {
              assetId: ((await repository.findCryptoAsset(coin)) ?? (await repository.createCryptoAsset(coin))).id,
              instrumentId: null,
              market: null,
            },
      );
    }
    return coins.get(coin)!;
  };

  // O dinheiro (euros…): a moeda do catálogo e o ativo de dinheiro dela; nulo se não houver
  const fiats = new Map<string, { currency: PortfolioCurrency; assetId: string } | null>();
  const fiatOf = async (code: string) => {
    if (!fiats.has(code)) {
      const currency = await repository.findCurrencyByCode(code);
      fiats.set(code, currency ? { currency, assetId: (await repository.ensureCashAsset(currency)).id } : null);
    }
    return fiats.get(code)!;
  };
  const skippedFiat = new Set<string>();

  // O preço em dólares de uma moeda numa hora (as stablecoins a 1); nulo sem mercado ou sem vela
  const prices = new Map<string, Promise<number | null>>();
  const withoutPrice = new Set<string>();
  const usdAt = async (coin: string, ms: number) => {
    if (STABLE_USD.includes(coin.toUpperCase())) return 1;
    const priceKey = `${coin}:${Math.floor(ms / 3_600_000)}`;
    if (!prices.has(priceKey))
      prices.set(
        priceKey,
        (async () => {
          const { market } = await coinOf(coin);
          return market ? stocks.closeAt(market, ms).catch(() => null) : null;
        })(),
      );
    const price = await prices.get(priceKey)!;
    if (price === null) withoutPrice.add(coin);
    return price;
  };

  type RowSource = Pick<BybitMovement, 'coin' | 'externalId' | 'externalType' | 'at'>;
  const cryptoRow = async (
    movement: RowSource,
    kind: string,
    quantity: number,
    amount: number,
    price: number | null,
    currencyId = usd.id,
  ): Promise<ImportedTransactionData> => {
    const { assetId, instrumentId } = await coinOf(movement.coin);
    return {
      portfolioId: portfolio.id,
      assetId,
      instrumentId,
      kind,
      date: isoDay(movement.at),
      quantity: round(quantity, 12),
      price: price === null ? null : round(price, 10),
      amount: round(amount, 8),
      currencyId,
      externalId: movement.externalId,
      externalType: movement.externalType,
      externalAt: new Date(movement.at),
      connectionId: connection.id,
    };
  };
  const cashRow = (
    movement: RowSource,
    fiat: { currency: PortfolioCurrency; assetId: string },
    kind: string,
    amount: number,
  ): ImportedTransactionData => ({
    portfolioId: portfolio.id,
    assetId: fiat.assetId,
    kind,
    date: isoDay(movement.at),
    quantity: round(amount, 8),
    price: null,
    amount: round(amount, 8),
    currencyId: fiat.currency.id,
    externalId: movement.externalId,
    externalType: movement.externalType,
    externalAt: new Date(movement.at),
    connectionId: connection.id,
  });

  const rows: ImportedTransactionData[] = [];
  for (const movement of movements) {
    switch (movement.kind) {
      case 'fee':
      case 'income':
        // Sem dinheiro: tira ou junta quantidade (custo ou ganho)
        rows.push(await cryptoRow(movement, 'adjust', movement.kind === 'fee' ? -movement.quantity : movement.quantity, 0, null));
        break;
      case 'in':
      case 'out': {
        // Entra ou sai de fora, com o valor da hora: para a rentabilidade não contar como ganho
        const price = await usdAt(movement.coin, movement.at);
        const row = await cryptoRow(movement, movement.kind === 'in' ? 'buy' : 'sell', movement.quantity, movement.quantity * (price ?? 0), price);
        rows.push({ ...row, externalType: IN_KIND });
        break;
      }
      case 'cash_in':
      case 'cash_out': {
        const fiat = await fiatOf(movement.coin);
        if (fiat) rows.push(cashRow(movement, fiat, movement.kind === 'cash_in' ? 'transfer_in' : 'transfer_out', movement.quantity));
        break;
      }
      default: {
        // Uma perna de um negócio ou conversão: o valor da cotada (em dólares, ou já em euros)
        const trade = movement.trade!;
        if (trade.fiat) {
          const fiat = await fiatOf(trade.quote);
          if (!fiat) {
            skippedFiat.add(trade.quote);
            break;
          }
          rows.push(await cryptoRow(movement, movement.kind, movement.quantity, trade.quoteQuantity, trade.quoteQuantity / movement.quantity, fiat.currency.id));
          break;
        }
        const quoteUsd = await usdAt(trade.quote, movement.at);
        const amount = trade.quoteQuantity * (quoteUsd ?? 0);
        rows.push(await cryptoRow(movement, movement.kind, movement.quantity, amount, quoteUsd === null ? null : amount / movement.quantity));
      }
    }
  }
  // Uma conversão de euros sem a moeda no catálogo fica toda de fora (nenhuma das pernas entrou)
  let imported = await repository.createImportedTransactions(rows);
  // As que já estavam com outro valor (as compras de antes, sem a comissão cobrada na base)
  // ficam com o de agora; as corrigidas à mão ficam como a pessoa as deixou
  const before = new Map((await allocations.findImportedRows(connection.id)).map((row) => [row.externalId, row]));
  for (const row of rows) {
    const current = before.get(row.externalId);
    if (!current || current.editedAt || row.externalType === IN_KIND || Math.abs(Number(current.amount) - row.amount) < 1e-6) continue;
    await repository.redateImportedTransaction(current.id, {
      date: current.date,
      externalAt: current.externalAt ?? new Date(row.externalAt),
      price: row.price ?? null,
      amount: row.amount,
    });
    imported += 1;
  }

  // --- o acerto com o saldo de todas as contas ---
  let opened = cursors.opened ?? false;
  if (balances) {
    const importedRows = await allocations.findImportedRows(connection.id);
    const ledger = ledgerQuantities(
      importedRows.map((row) => ({
        kind: row.kind,
        quantity: Number(row.quantity),
        ticker: row.asset.ticker,
        cash: row.asset.subClass === 'cash',
      })),
    );
    // O saldo inicial de uma moeda entra 1 s antes do primeiro movimento dela (o que a API
    // não mostra, como uma compra com cartão, aconteceu antes disso); sem movimentos, agora,
    // que é quando se sabe que lá está. No início do histórico (2 anos atrás) contava como
    // ganho ou perda a subida e o câmbio de um tempo em que talvez não se tivesse a moeda.
    const firstMove = new Map<string, number>();
    for (const row of importedRows) {
      const coin = row.asset.ticker?.toUpperCase();
      if (!coin || ADJUST_ID.test(row.externalId ?? '')) continue;
      const ms = (row.externalAt ?? row.date).getTime();
      if (ms < (firstMove.get(coin) ?? Infinity)) firstMove.set(coin, ms);
    }
    const openingAt = (coin: string) => {
      const first = firstMove.get(coin);
      return first === undefined ? now : first - 1000;
    };
    // Os saldos iniciais já gravados com a regra antiga passam para o sítio certo
    for (const row of importedRows) {
      const coin = row.externalId?.startsWith(`${uid}:opening:`) ? row.asset.ticker?.toUpperCase() : undefined;
      if (!coin || !firstMove.has(coin) || row.asset.subClass === 'cash' || row.editedAt) continue;
      const at = openingAt(coin);
      if ((row.externalAt ?? row.date).getTime() === at) continue;
      const quantity = Number(row.quantity);
      const price = await usdAt(coin, at);
      await repository.redateImportedTransaction(row.id, {
        date: isoDay(at),
        externalAt: new Date(at),
        price: price === null ? null : round(price, 10),
        amount: round(quantity * (price ?? 0), 8),
      });
      imported += 1;
    }
    // Um saldo inicial que um movimento descoberto depois já explica (uma compra com cartão que
    // agora se lê, antes dele) encolhe, ou sai, em vez de ficar a mais com uma saída de fora
    for (const { coin, diff } of balanceDiffs(ledger, balances)) {
      if (diff >= 0) continue;
      const opening = importedRows.find((row) => row.externalId === `${uid}:opening:${coin}` && row.kind === 'buy');
      if (!opening || opening.editedAt) continue;
      const openingMs = (opening.externalAt ?? opening.date).getTime();
      const explained = importedRows
        .filter(
          (row) =>
            row.asset.ticker?.toUpperCase() === coin &&
            row.kind === 'buy' &&
            !ADJUST_ID.test(row.externalId ?? '') &&
            (row.externalAt ?? row.date).getTime() <= openingMs,
        )
        .reduce((sum, row) => sum + Number(row.quantity), 0);
      const shrink = Math.min(-diff, Number(opening.quantity), explained);
      if (shrink <= 0) continue;
      const left = round(Number(opening.quantity) - shrink, 12);
      if (left <= 1e-12) await repository.deleteImportedTransaction(opening.id);
      else
        await repository.resizeImportedTransaction(opening.id, {
          quantity: left,
          amount: round(Number(opening.amount) * (left / Number(opening.quantity)), 8),
        });
      ledger.set(coin, (ledger.get(coin) ?? 0) - shrink);
      imported += 1;
    }
    const extra: ImportedTransactionData[] = [];
    for (const { coin, diff } of balanceDiffs(ledger, balances)) {
      const at = opened ? now : openingAt(coin);
      const source = {
        coin,
        // Com a conta (duas contas podem ir para o mesmo portefólio) e o instante: um acerto por volta, não por dia
        externalId: opened ? `${uid}:balance:${coin}:${now}` : `${uid}:opening:${coin}`,
        externalType: IN_KIND,
        at,
      };
      if (FIAT.includes(coin)) {
        // Euros que entraram ou saíram (do banco, de um cartão): depósito ou levantamento
        const fiat = await fiatOf(coin);
        if (fiat) extra.push(cashRow({ ...source, externalType: 'BALANCE' }, fiat, diff > 0 ? 'deposit' : 'withdrawal', Math.abs(diff)));
        else skippedFiat.add(coin);
        continue;
      }
      // O que não se explica entra (ou sai) de fora com o valor da hora
      const price = await usdAt(coin, at);
      extra.push(await cryptoRow(source, diff > 0 ? 'buy' : 'sell', Math.abs(diff), Math.abs(diff) * (price ?? 0), price));
    }
    imported += await repository.createImportedTransactions(extra);
    opened = true;
  }

  // As novas entram no da corretora; daqui vão para os portefólios escolhidos
  if (imported) await applyBrokerAllocations(connection, repository, allocations);
  const instrumentIds = [...coins.values()].map((coin) => coin.instrumentId).filter((id): id is string => id !== null);
  if (instrumentIds.length) await stocks.syncPrices(instrumentIds);

  const syncedAt = new Date();
  const view = await repository.findConnectionView(connection.userId, connection.id);
  for (const item of view?.portfolios ?? []) await repository.markPortfolioSynced(item.id, syncedAt);
  const current = await repository.findConnection(connection.id);
  const next: BybitCursors = { host: credentials.host, start, deposits: now, internal: now, withdrawals: now, trades: now, funding: now, opened };
  const warnings = [
    balances ? null : 'Sem o saldo da conta (a chave não deixa ler a carteira): as quantidades não se acertam',
    withoutPrice.size ? `Moedas sem preço em dólares: ${[...withoutPrice].sort().join(', ')}` : null,
    skippedFiat.size ? `Moedas que não estão no catálogo: ${[...skippedFiat].sort().join(', ')}` : null,
    key.deadlineDay !== undefined && key.deadlineDay > 0 && key.deadlineDay <= EXPIRY_WARN_DAYS
      ? `A chave expira daqui a ${key.deadlineDay} dias`
      : null,
  ].filter(Boolean);
  await repository.updateConnection(connection.id, {
    syncedAt,
    cursors: next,
    status: (current ?? connection).status === 'paused' ? 'paused' : 'active',
    lastError: warnings.length ? warnings.join('. ') : null,
  });
  return { imported };
}
