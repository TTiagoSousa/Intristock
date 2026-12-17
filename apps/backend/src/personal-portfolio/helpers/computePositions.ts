import type { CurrencyService } from 'src/currency/currency.service';
import { isoDay } from 'src/utils/dates';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import {
  PortfolioCurrency,
  PortfolioTransactionWithRefs,
} from '../repositories/personal-portfolio-repository';
import {
  applyToPosition,
  compareLedger,
  emptyPosition,
  Position,
  POSITION_SIGN,
  priceCurrency,
  priceMarketOf,
} from './portfolioLedger';

const round = (value: number, digits = 2) =>
  Math.round(value * 10 ** digits) / 10 ** digits;
// Para a variação do dia: os fechos destes últimos dias chegam (um fim de semana prolongado)
const CHANGE_LOOKBACK_DAYS = 10;

export type ComputePositionsOptions = {
  // A que posição pertence cada transação (o mercado; o ativo, para juntar mercados; o portefólio + o mercado)
  keyOf: (tx: PortfolioTransactionWithRefs) => string;
  // O preço de agora na corretora (cripto), para bater com o que ela mostra
  priceNow?: (market: {
    source: string;
    type: string;
    symbol: string;
  }) => Promise<number | null>;
  // A moeda em que vem também tudo (`display`)
  display?: { currencyId: string; currencyService: CurrencyService };
  // Também a variação do dia (o último fecho contra o de antes)
  withChange?: boolean;
};

/**
 * As posições destas transações (as de ações, cripto e bens; o dinheiro fica de fora): a quantidade, o custo médio e o
 * realizado na moeda das compras, e o último fecho do mercado de onde vem o preço, com o valor na moeda dele. As
 * fechadas vêm no fim, com o que se ganhou nelas. Nas cripto abertas o preço é o de agora na corretora (`priceNow`);
 * sem ele, o último fecho.
 *
 * Com `display` cada posição traz também, nessa moeda, o custo e o realizado pela cotação do dia de cada compra e
 * venda (o que se pagou mesmo) e o preço e o valor pela de agora. A diferença entre os dois já leva o câmbio. Com
 * `withChange`, a variação do dia: o preço de agora (ou o último fecho) contra o fecho anterior.
 */
export async function computePositions(
  allTransactions: PortfolioTransactionWithRefs[],
  repository: PrismaPersonalPortfolioRepository,
  options: ComputePositionsOptions,
) {
  const { keyOf, priceNow, display, withChange } = options;
  const transactions = allTransactions
    .filter((tx) => tx.kind in POSITION_SIGN)
    .sort(compareLedger);

  type Row = Position & {
    key: string;
    first: PortfolioTransactionWithRefs;
    currency: PortfolioCurrency;
    // As compras em mais do que uma moeda (só a `display` soma bem)
    mixed: boolean;
    portfolioIds: Set<string>;
    shown: Position;
  };
  const target = display
    ? await repository.findCurrency(display.currencyId)
    : null;
  const priceCodes = [
    ...new Set(
      transactions.flatMap((tx) => {
        const market = priceMarketOf(tx.instrument);
        return market ? [priceCurrency(market.quote).code] : [];
      }),
    ),
  ];
  const priceCurrencies = new Map(
    (await repository.findCurrenciesByCodes(priceCodes)).map((currency) => [
      currency.shortCode,
      currency,
    ]),
  );
  const converter =
    target && display
      ? await display.currencyService.converter(target, [
          ...transactions.map((tx) => ({
            currency: tx.currency,
            day: isoDay(tx.date),
            hour: tx.rateHour,
          })),
          ...[...priceCurrencies.values()].map((currency) => ({ currency })),
        ])
      : null;

  const rows = new Map<string, Row>();
  for (const tx of transactions) {
    const key = keyOf(tx);
    const row =
      rows.get(key) ??
      ({
        ...emptyPosition(),
        key,
        first: tx,
        currency: tx.currency,
        mixed: false,
        portfolioIds: new Set<string>(),
        shown: emptyPosition(),
      } as Row);
    if (tx.currencyId !== row.currency.id) row.mixed = true;
    row.portfolioIds.add(tx.portfolioId);
    applyToPosition(row, tx.kind, Number(tx.quantity), Number(tx.amount));
    if (converter)
      applyToPosition(
        row.shown,
        tx.kind,
        Number(tx.quantity),
        converter.convert(
          Number(tx.amount),
          tx.currency,
          isoDay(tx.date),
          tx.rateHour,
        ),
      );
    rows.set(key, row);
  }

  const markets = [
    ...new Map(
      [...rows.values()].flatMap((row) => {
        const market = priceMarketOf(row.first.instrument);
        return market ? [[market.id, market] as const] : [];
      }),
    ).values(),
  ];
  const priceIds = markets.map((market) => market.id);
  const latest = new Map<
    string,
    { close: number; date: Date | string; live?: boolean }
  >(
    (await repository.findLatestPrices(priceIds)).map((price) => [
      price.instrumentId,
      price,
    ]),
  );
  if (priceNow) {
    const open = new Set(
      [...rows.values()]
        .filter((row) => row.quantity > 0)
        .flatMap((row) => priceMarketOf(row.first.instrument)?.id ?? []),
    );
    await Promise.all(
      markets
        .filter((market) => open.has(market.id))
        .map(async (market) => {
          const close = await priceNow(market);
          if (close)
            latest.set(market.id, { close, date: new Date(), live: true });
        }),
    );
  }

  // O fecho anterior de cada mercado: antes do dia do último preço (ao vivo, o último fecho de antes de hoje)
  const previous = new Map<string, number>();
  if (withChange && priceIds.length) {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - CHANGE_LOOKBACK_DAYS);
    const series = await repository.findPriceSeries(priceIds, since);
    for (const id of priceIds) {
      const price = latest.get(id);
      if (!price) continue;
      const day = price.live
        ? isoDay(new Date())
        : isoDay(new Date(price.date));
      const before = series
        .filter((row) => row.instrumentId === id && isoDay(row.date) < day)
        .at(-1);
      if (before) previous.set(id, before.close);
    }
  }

  const result = [...rows.values()].map((row) => {
    const market = priceMarketOf(row.first.instrument);
    const price = market ? latest.get(market.id) : undefined;
    const unit = market ? priceCurrency(market.quote) : null;
    const valueCurrency = unit
      ? (priceCurrencies.get(unit.code) ?? null)
      : null;
    const goods = row.first.asset.subClass === 'vehicle';
    const value =
      price && unit
        ? row.quantity * price.close * unit.factor
        : goods
          ? row.quantity * row.lastUnitPrice
          : null;
    // Na moeda escolhida: o valor e o preço à cotação de agora, o custo e o realizado às de cada dia
    const now = (amount: number, currency: PortfolioCurrency | null) =>
      converter && currency ? converter.convert(amount, currency, null) : null;
    const shownValue =
      value === null
        ? null
        : now(value, price && valueCurrency ? valueCurrency : row.currency);
    const shownClose =
      price && unit && valueCurrency
        ? now(price.close * unit.factor, valueCurrency)
        : null;
    const before = market ? previous.get(market.id) : undefined;
    const changePct =
      price && before ? round((price.close / before - 1) * 100) : null;
    const shownChange =
      price && before && unit && valueCurrency && row.quantity
        ? now(
            row.quantity * (price.close - before) * unit.factor,
            valueCurrency,
          )
        : null;
    return {
      key: row.key,
      portfolioIds: [...row.portfolioIds],
      asset: row.first.asset,
      instrumentId: row.first.instrumentId,
      symbol: row.first.instrument?.symbol ?? null,
      priceSymbol: market?.symbol ?? null,
      // O mercado de onde vem o preço (o gráfico do ativo pede-lhe as velas)
      priceMarket: market
        ? { id: market.id, source: market.source, quote: market.quote }
        : null,
      quantity: round(row.quantity, 8),
      cost: round(row.cost),
      averageCost: row.quantity ? round(row.cost / row.quantity, 6) : null,
      realized: round(row.realized),
      currency: row.currency,
      mixedCurrencies: row.mixed,
      price:
        price && unit && valueCurrency
          ? {
              close: price.close,
              date: price.date,
              quote: market!.quote,
              currency: valueCurrency,
            }
          : null,
      // Na moeda do preço (GBX já em libras); num bem (uma mota), a última avaliação, na moeda dele
      value: value === null ? null : round(value),
      // A moeda em que o valor conta (a exposição): a do preço ou, sem ele, a das compras
      valueCurrency: price && valueCurrency ? valueCurrency : row.currency,
      changePct,
      goods,
      display:
        target && converter
          ? {
              currency: target,
              cost: round(row.shown.cost),
              averageCost: row.quantity
                ? round(row.shown.cost / row.quantity, 6)
                : null,
              realized: round(row.shown.realized),
              close: shownClose === null ? null : round(shownClose, 8),
              value: shownValue === null ? null : round(shownValue),
              change: shownChange === null ? null : round(shownChange),
            }
          : null,
    };
  });
  return result.sort(
    (a, b) =>
      Number(b.quantity > 0) - Number(a.quantity > 0) ||
      a.asset.name.localeCompare(b.asset.name),
  );
}

export type ComputedPosition = Awaited<
  ReturnType<typeof computePositions>
>[number];
