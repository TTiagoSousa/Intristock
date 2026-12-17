import { pickDisplayCurrency } from 'src/currency/helpers/pickDisplayCurrency';
import type { CurrencyService } from 'src/currency/currency.service';
import { isoDay } from 'src/utils/dates';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';

// O que o dinheiro rende sem se vender nada
const INCOME_KINDS = ['dividend', 'interest'] as const;
type IncomeKind = (typeof INCOME_KINDS)[number];
// Quantos meses à frente se estima e de quantos meses para trás vem a média dos juros
const FORECAST_MONTHS = 12;
const INTEREST_AVERAGE_MONTHS = 3;

const round = (value: number) => Math.round(value * 100) / 100;
const monthOf = (date: Date) => isoDay(date).slice(0, 7);
const addMonths = (month: string, count: number) => {
  const [year, index] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, index - 1 + count, 1));
  return date.toISOString().slice(0, 7);
};

/**
 * Os rendimentos dos portefólios numa moeda: os dividendos e os juros (também os das contas poupança), cada um pela
 * cotação do dia dele. Cada mês desde o primeiro, os totais (este ano, os últimos 12 meses, desde sempre), de onde
 * vêm (os dividendos por ativo, os juros por portefólio), quanto rendem ao ano sobre o valor médio dos últimos 12
 * meses (`averageValue`, do resumo) e uma estimativa dos próximos 12: os dividendos do mesmo mês do ano passado e os
 * juros à média dos últimos 3 meses acabados. Os estornos (valor negativo) descontam.
 */
export async function summarizeIncome(
  userId: string,
  currencyId: string | undefined,
  averageValue: number | null,
  repository: PrismaPersonalPortfolioRepository,
  currencyService: CurrencyService,
) {
  const [portfolios, all] = await Promise.all([
    repository.findPortfolios(userId),
    repository.findUserTransactions(userId),
  ]);
  const incomes = all.filter((tx) =>
    (INCOME_KINDS as readonly string[]).includes(tx.kind),
  );
  const currency = await pickDisplayCurrency(
    currencyId,
    incomes.map((tx) => tx.currencyId),
    repository,
  );
  if (!currency) return null;
  const converter = await currencyService.converter(
    currency,
    incomes.map((tx) => ({
      currency: tx.currency,
      day: isoDay(tx.date),
      hour: tx.rateHour,
    })),
  );
  const names = new Map(
    portfolios.map((p) => [p.id, { name: p.name, platform: p.platform }]),
  );

  const today = new Date();
  const thisMonth = monthOf(today);
  const yearStart = `${today.getUTCFullYear()}-01`;
  const twelveAgo = addMonths(thisMonth, -11);

  const byMonth = new Map<string, Record<IncomeKind, number>>();
  const sources = new Map<
    string,
    {
      key: string;
      kind: IncomeKind;
      name: string;
      ticker: string | null;
      assetId: string | null;
      total: number;
      last12: number;
      count: number;
    }
  >();
  const totals = { year: 0, last12: 0, all: 0 };
  for (const tx of incomes) {
    const kind = tx.kind as IncomeKind;
    const value = converter.convert(
      Number(tx.amount),
      tx.currency,
      isoDay(tx.date),
      tx.rateHour,
    );
    const month = monthOf(tx.date);
    const row = byMonth.get(month) ?? { dividend: 0, interest: 0 };
    row[kind] += value;
    byMonth.set(month, row);
    totals.all += value;
    if (month >= yearStart) totals.year += value;
    if (month >= twelveAgo) totals.last12 += value;

    // Um dividendo é do ativo que o pagou; um juro, do portefólio (o ativo é o dinheiro)
    const fromAsset = kind === 'dividend' && tx.asset.subClass !== 'cash';
    const key = fromAsset
      ? `asset:${tx.assetId}`
      : `portfolio:${tx.portfolioId}`;
    const source = sources.get(key) ?? {
      key,
      kind,
      name: fromAsset
        ? tx.asset.name
        : (names.get(tx.portfolioId)?.name ?? '—'),
      ticker: fromAsset ? tx.asset.ticker : null,
      assetId: fromAsset ? tx.assetId : null,
      total: 0,
      last12: 0,
      count: 0,
    };
    source.total += value;
    if (month >= twelveAgo) source.last12 += value;
    source.count += 1;
    sources.set(key, source);
  }

  const months: { month: string; dividend: number; interest: number }[] = [];
  const first = [...byMonth.keys()].sort()[0];
  if (first)
    for (let month = first; month <= thisMonth; month = addMonths(month, 1)) {
      const row = byMonth.get(month) ?? { dividend: 0, interest: 0 };
      months.push({
        month,
        dividend: round(row.dividend),
        interest: round(row.interest),
      });
    }

  // A estimativa: os dividendos de há um ano nesse mês; os juros à média dos últimos meses acabados
  const lastFull = Array.from(
    { length: INTEREST_AVERAGE_MONTHS },
    (_, index) =>
      byMonth.get(addMonths(thisMonth, -(index + 1)))?.interest ?? 0,
  );
  const interestAverage =
    lastFull.reduce((sum, value) => sum + value, 0) / INTEREST_AVERAGE_MONTHS;
  const forecast = Array.from({ length: FORECAST_MONTHS }, (_, index) => {
    const month = addMonths(thisMonth, index + 1);
    return {
      month,
      dividend: round(byMonth.get(addMonths(month, -12))?.dividend ?? 0),
      interest: round(interestAverage),
    };
  });

  return {
    currency: {
      id: currency.id,
      shortCode: currency.shortCode,
      symbol: currency.symbol,
    },
    estimatedRates: converter.estimated(),
    totals: {
      year: round(totals.year),
      last12: round(totals.last12),
      all: round(totals.all),
      // Os últimos 12 meses sobre o valor médio deles (nulo sem valor para dividir)
      yieldPct:
        averageValue && averageValue >= 1
          ? round((totals.last12 / averageValue) * 100)
          : null,
      forecast12: round(
        forecast.reduce((sum, row) => sum + row.dividend + row.interest, 0),
      ),
    },
    months,
    forecast,
    sources: [...sources.values()]
      .map((source) => ({
        ...source,
        total: round(source.total),
        last12: round(source.last12),
      }))
      .sort((a, b) => b.total - a.total),
  };
}
