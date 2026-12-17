import { NotFoundException } from '@nestjs/common';
import { pickDisplayCurrency } from 'src/currency/helpers/pickDisplayCurrency';
import type { CurrencyService } from 'src/currency/currency.service';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { PortfolioCurrency } from '../repositories/personal-portfolio-repository';
import { allocationCategory } from './findPortfolioAllocation';
import { computePositions } from './computePositions';
import { CASH_SIGN } from './portfolioLedger';

const round = (value: number, digits = 2) =>
  Math.round(value * 10 ** digits) / 10 ** digits;
// Abaixo disto (na moeda) um saldo de dinheiro é zero
const MIN_CASH = 0.005;

export type AllPositionsQuery = {
  currencyId?: string;
  portfolioId?: string;
  assetId?: string;
  // Um ativo numa linha só, de todos os portefólios (senão, uma por portefólio)
  merge?: boolean;
};

/** O país de um ativo: o que está no catálogo ou, sem ele, as duas letras do ISIN. */
export const assetCountry = (asset: {
  country: string | null;
  isin: string | null;
}) =>
  asset.country?.toUpperCase() ||
  (asset.isin && /^[A-Z]{2}/.test(asset.isin) ? asset.isin.slice(0, 2) : null);

/**
 * Tudo o que a pessoa tem, de todos os portefólios (ou de um, ou de um ativo), numa moeda: as posições (o
 * `computePositions`, com a variação do dia) e o dinheiro de cada moeda, cada um com o peso no total. Com `merge`, um
 * ativo é uma linha só (o mesmo ativo em mercados ou portefólios diferentes junta-se; o dinheiro, uma por moeda).
 */
export async function findAllPositions(
  userId: string,
  query: AllPositionsQuery,
  repository: PrismaPersonalPortfolioRepository,
  currencyService: CurrencyService,
  priceNow?: (market: {
    source: string;
    type: string;
    symbol: string;
  }) => Promise<number | null>,
) {
  const [portfolios, allTransactions] = await Promise.all([
    repository.findPortfolios(userId),
    repository.findUserTransactions(userId),
  ]);
  const transactions = allTransactions.filter(
    (tx) =>
      (!query.portfolioId || tx.portfolioId === query.portfolioId) &&
      (!query.assetId || tx.assetId === query.assetId),
  );
  const currency = await pickDisplayCurrency(query.currencyId, [], repository);
  if (!currency) throw new NotFoundException('Moeda não encontrada');
  const byPortfolio = new Map(
    portfolios.map((p) => [
      p.id,
      { id: p.id, name: p.name, platform: p.platform },
    ]),
  );

  const positions = await computePositions(transactions, repository, {
    keyOf: (tx) =>
      query.merge
        ? tx.assetId
        : `${tx.portfolioId}|${tx.instrumentId ?? tx.assetId}`,
    priceNow,
    display: { currencyId: currency.id, currencyService },
    withChange: true,
  });

  // O dinheiro: por moeda (e por portefólio, sem juntar)
  const cash = new Map<
    string,
    { portfolioId: string | null; currency: PortfolioCurrency; amount: number }
  >();
  for (const tx of transactions) {
    if (!(tx.kind in CASH_SIGN)) continue;
    const key = query.merge
      ? tx.currencyId
      : `${tx.portfolioId}|${tx.currencyId}`;
    const row = cash.get(key) ?? {
      portfolioId: query.merge ? null : tx.portfolioId,
      currency: tx.currency,
      amount: 0,
    };
    row.amount += CASH_SIGN[tx.kind] * Number(tx.amount);
    cash.set(key, row);
  }
  const converter = await currencyService.converter(
    currency,
    [...cash.values()].map((row) => ({ currency: row.currency })),
  );

  const positionRows = positions.map((position) => {
    const shown = position.display!;
    const open = Boolean(position.quantity);
    // Sem fecho nem avaliação, o valor é o custo (não se inventa ganho)
    const value = open ? (shown.value ?? shown.cost) : 0;
    const gain = open ? value - shown.cost : 0;
    return {
      key: position.key,
      type: 'position' as const,
      asset: position.asset,
      category: allocationCategory(
        position.asset.subClass,
        position.asset.assetClass,
      ),
      country: assetCountry(position.asset),
      symbol: position.symbol,
      priceSymbol: position.priceSymbol,
      priceMarket: position.priceMarket,
      portfolio:
        query.merge || position.portfolioIds.length !== 1
          ? null
          : (byPortfolio.get(position.portfolioIds[0]) ?? null),
      portfolioCount: position.portfolioIds.length,
      quantity: position.quantity,
      goods: position.goods,
      priced: Boolean(position.price) || position.goods,
      // Na moeda pedida
      averageCost: shown.averageCost,
      close: shown.close,
      cost: open ? shown.cost : 0,
      value: round(value),
      gain: round(gain),
      gainPct: open && shown.cost > 0 ? round((gain / shown.cost) * 100) : null,
      realized: shown.realized,
      change: shown.change,
      changePct: position.changePct,
      // Na moeda dele (o preço do mercado, ou o custo médio das compras quando são todas na mesma moeda)
      native: {
        currency: position.price?.currency ?? position.currency,
        close: position.price
          ? position.price.quote === 'GBX'
            ? position.price.close / 100
            : position.price.close
          : null,
        closeDate: position.price?.date ?? null,
        averageCost: position.mixedCurrencies ? null : position.averageCost,
        averageCostCurrency: position.currency,
      },
      exposureCurrency: position.valueCurrency.shortCode,
    };
  });

  const cashRows = [...cash.entries()]
    .filter(([, row]) => Math.abs(row.amount) >= MIN_CASH)
    .map(([key, row]) => {
      const value = converter.convert(row.amount, row.currency);
      return {
        key: `cash|${key}`,
        type: 'cash' as const,
        asset: {
          id: `cash:${row.currency.id}`,
          name: row.currency.name,
          assetClass: 'liquidity',
          subClass: 'cash',
          ticker: row.currency.shortCode,
          isin: null,
          country: null,
        },
        category: 'cash' as const,
        country: null,
        symbol: row.currency.shortCode,
        priceSymbol: null,
        priceMarket: null,
        portfolio: row.portfolioId
          ? (byPortfolio.get(row.portfolioId) ?? null)
          : null,
        portfolioCount: 1,
        quantity: round(row.amount),
        goods: false,
        priced: true,
        averageCost: null,
        close: null,
        cost: round(value),
        value: round(value),
        gain: 0,
        gainPct: null,
        realized: 0,
        change: null,
        changePct: null,
        native: {
          currency: row.currency,
          close: null,
          closeDate: null,
          averageCost: null,
          averageCostCurrency: row.currency,
        },
        exposureCurrency: row.currency.shortCode,
      };
    });

  const rows = [...positionRows, ...cashRows];
  const openRows = rows.filter((row) => row.type === 'cash' || row.quantity);
  const total = openRows.reduce((sum, row) => sum + row.value, 0);
  const withShare = rows.map((row) => ({
    ...row,
    share:
      total > 0 && (row.type === 'cash' || row.quantity)
        ? round((row.value / total) * 100)
        : 0,
  }));
  // Abertas primeiro, do maior valor; as fechadas no fim
  withShare.sort(
    (a, b) =>
      Number(b.type === 'cash' || Boolean(b.quantity)) -
        Number(a.type === 'cash' || Boolean(a.quantity)) ||
      b.value - a.value ||
      a.asset.name.localeCompare(b.asset.name),
  );

  const sum = (pick: (row: (typeof rows)[number]) => number | null) =>
    round(rows.reduce((acc, row) => acc + (pick(row) ?? 0), 0));
  return {
    currency: {
      id: currency.id,
      shortCode: currency.shortCode,
      symbol: currency.symbol,
    },
    estimatedRates: converter.estimated(),
    rows: withShare,
    totals: {
      value: round(total),
      cost: sum((row) => (row.type === 'cash' || row.quantity ? row.cost : 0)),
      gain: sum((row) => row.gain),
      realized: sum((row) => row.realized),
      change: sum((row) => row.change),
    },
  };
}

export type AllPositions = Awaited<ReturnType<typeof findAllPositions>>;
