import { NotFoundException } from '@nestjs/common';
import type { CurrencyService } from 'src/currency/currency.service';
import { isoDay } from 'src/utils/dates';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { findAllPositions } from './findAllPositions';
import { allocationCategory } from './findPortfolioAllocation';
import { IN_KIND, priceCurrency, priceMarketOf } from './portfolioLedger';

const round = (value: number, digits = 2) =>
  Math.round(value * 10 ** digits) / 10 ** digits;
// Os mercados com velas para o gráfico (as corretoras de cripto e o Yahoo)
const CHART_SOURCES = ['binance', 'coinbase', 'bybit', 'yahoo'];

/**
 * Um ativo da pessoa, numa moeda: o que é, o mercado do gráfico (de onde vem o preço), quanto se tem em cada
 * portefólio e no total, os dividendos recebidos e as compras e vendas para marcar no gráfico — cada uma ao preço por
 * unidade na moeda do mercado (convertido à cotação do dia dela, se foi noutra moeda).
 */
export async function findAssetDetail(
  userId: string,
  assetId: string,
  currencyId: string | undefined,
  repository: PrismaPersonalPortfolioRepository,
  currencyService: CurrencyService,
  priceNow?: (market: {
    source: string;
    type: string;
    symbol: string;
  }) => Promise<number | null>,
) {
  const transactions = (await repository.findUserTransactions(userId)).filter(
    (tx) => tx.assetId === assetId,
  );
  if (!transactions.length) throw new NotFoundException('Ativo não encontrado');
  const positions = await findAllPositions(
    userId,
    { currencyId, assetId },
    repository,
    currencyService,
    priceNow,
  );
  const first = transactions[0];
  const market =
    transactions.map((tx) => priceMarketOf(tx.instrument)).find(Boolean) ??
    null;

  // As compras e as vendas no gráfico: o preço por unidade na moeda do mercado
  const trades = transactions.filter(
    (tx) =>
      (tx.kind === 'buy' || tx.kind === 'sell') && Number(tx.quantity) > 0,
  );
  const unit = market ? priceCurrency(market.quote) : null;
  const quoteCurrency = unit
    ? await repository.findCurrencyByCode(unit.code)
    : null;
  const toQuote = quoteCurrency
    ? await currencyService.converter(
        quoteCurrency,
        trades.map((tx) => ({
          currency: tx.currency,
          day: isoDay(tx.date),
          hour: tx.rateHour,
        })),
      )
    : null;
  const priced = trades.map((tx) => {
    const perUnit = Number(tx.amount) / Number(tx.quantity);
    const price =
      toQuote && unit
        ? toQuote.convert(perUnit, tx.currency, isoDay(tx.date), tx.rateHour) /
          unit.factor
        : null;
    return {
      id: tx.id,
      kind: tx.kind,
      time: Math.floor((tx.externalAt ?? tx.date).getTime() / 1000),
      quantity: Number(tx.quantity),
      price: price === null ? null : round(price, 8),
      // As entradas e saídas de fora que a corretora deu (depósitos, levantamentos, acertos do saldo) não são negócios
      shown: !(tx.externalType === IN_KIND && tx.externalId),
    };
  });
  priced.sort((a, b) => a.time - b.time);
  const markers = priced
    .filter((marker) => marker.shown)
    .map(({ id, kind, time, quantity, price }) => ({
      id,
      kind,
      time,
      quantity,
      price,
    }));

  // A posição aberta no gráfico: desde a compra que a abriu, ao custo médio na moeda do mercado (as vendas não o mudam)
  let held = 0;
  let averagePrice = 0;
  let since: number | null = null;
  for (const marker of priced) {
    if (marker.price === null) continue;
    if (marker.kind === 'buy') {
      if (held <= 1e-12) since = marker.time;
      averagePrice =
        (averagePrice * held + marker.price * marker.quantity) /
        (held + marker.quantity);
      held += marker.quantity;
    } else {
      held = Math.max(held - marker.quantity, 0);
      if (held <= 1e-12) {
        held = 0;
        averagePrice = 0;
        since = null;
      }
    }
  }
  const openPosition =
    since !== null && held > 1e-12
      ? {
          since,
          quantity: round(held, 8),
          averagePrice: round(averagePrice, 8),
        }
      : null;

  // Os dividendos, cada um à cotação do dia dele
  const dividends = transactions.filter((tx) => tx.kind === 'dividend');
  const display = positions.currency
    ? await repository.findCurrency(positions.currency.id)
    : null;
  const toDisplay = display
    ? await currencyService.converter(
        display,
        dividends.map((tx) => ({
          currency: tx.currency,
          day: isoDay(tx.date),
          hour: tx.rateHour,
        })),
      )
    : null;
  const dividendTotal = toDisplay
    ? dividends.reduce(
        (sum, tx) =>
          sum +
          toDisplay.convert(
            Number(tx.amount),
            tx.currency,
            isoDay(tx.date),
            tx.rateHour,
          ),
        0,
      )
    : 0;

  const rows = positions.rows.filter((row) => row.type === 'position');
  const quantity = rows.reduce((sum, row) => sum + row.quantity, 0);
  const cost = rows.reduce((sum, row) => sum + row.cost, 0);
  const value = rows.reduce((sum, row) => sum + row.value, 0);
  const lead = rows.find((row) => row.close !== null) ?? rows[0];
  return {
    asset: {
      id: first.asset.id,
      name: first.asset.name,
      ticker: first.asset.ticker,
      isin: first.asset.isin,
      subClass: first.asset.subClass,
      category: allocationCategory(
        first.asset.subClass,
        first.asset.assetClass,
      ),
      goods: first.asset.subClass === 'vehicle',
    },
    market:
      market && CHART_SOURCES.includes(market.source)
        ? {
            instrumentId: market.id,
            symbol: market.symbol,
            source: market.source,
            type: market.type,
            quote: market.quote,
          }
        : null,
    currency: positions.currency,
    totals: {
      quantity: round(quantity, 8),
      cost: round(cost),
      value: round(value),
      gain: round(value - cost),
      gainPct:
        cost > 0 && quantity ? round(((value - cost) / cost) * 100) : null,
      averageCost: quantity ? round(cost / quantity, 6) : null,
      realized: round(rows.reduce((sum, row) => sum + row.realized, 0)),
      dividends: round(dividendTotal),
      close: lead?.close ?? null,
      native: lead?.native ?? null,
      changePct: lead?.changePct ?? null,
      change: round(rows.reduce((sum, row) => sum + (row.change ?? 0), 0)),
    },
    positions: rows,
    markers,
    // Só se ainda se tem (o que as contas das posições dizem)
    openPosition: quantity > 0 ? openPosition : null,
  };
}
