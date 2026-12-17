import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage } from '../useAsyncRequest';
import {
  PORTFOLIO_CHANGED_EVENT,
  type Personal_Portfolio,
  type Portfolio_Currency,
  type Portfolio_Platform,
} from './usePersonalPortfolio';

// As páginas de leitura do portefólio (posições, ativo, rendimentos, análise): o servidor faz as contas, o
// ecrã só desenha. Todas voltam a pedir depois de gravar uma transação (`portfolio:changed`).

type Short_Currency = { id: string; shortCode: string; symbol: string };

/**
 * Um GET que volta a pedir quando as transações mudam. Enquanto o novo não chega, fica o que já se tinha (sem piscar
 * a página); o `key` muda quando os parâmetros mudam (para saber se o que se vê ainda é o pedido).
 */
const usePortfolioGet = <T>(url: string | null, params: Record<string, string | number | undefined>) => {
  const [data, setData] = useState<{ key: string; value: T } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const retry = useCallback(() => setVersion((value) => value + 1), []);
  const key = `${url}|${JSON.stringify(params)}`;

  useEffect(() => {
    window.addEventListener(PORTFOLIO_CHANGED_EVENT, retry);
    return () => window.removeEventListener(PORTFOLIO_CHANGED_EVENT, retry);
  }, [retry]);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ''));
    http
      .get<T>(url, { params: clean })
      .then(({ data: value }) => {
        if (cancelled) return;
        setData({ key, value });
        setError(null);
      })
      .catch((reason) => !cancelled && setError(getErrorMessage(reason)));
    return () => {
      cancelled = true;
    };
    // O `key` já leva o url e os parâmetros
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  return { data: data?.value ?? null, stale: Boolean(data && data.key !== key), error, retry };
};

/** Os portefólios da pessoa (para os filtros). */
export const usePortfolioList = () =>
  usePortfolioGet<Personal_Portfolio[]>(End_Points.Personal_Portfolios_Endpoint(), {});

/** Uma janela do crescimento do total: de onde parte, o que entrou e o ganho. */
export interface Growth_Window {
  from: string;
  startValue: number;
  value: number;
  flows: number;
  gain: number;
  twrPct: number | null;
}

export interface Portfolio_Growth {
  currency: Short_Currency | null;
  all: Growth_Window | null;
  year: Growth_Window | null;
  month: Growth_Window | null;
}

/** Quanto o total cresceu desde o início, este ano e no último mês. */
export const usePortfolioGrowth = (currencyId: string) =>
  usePortfolioGet<Portfolio_Growth>(End_Points.Personal_Portfolio_Growth_Endpoint(), { currencyId });

export type Holding_Category = 'cash' | 'securities' | 'crypto' | 'property' | 'goods' | 'other';

/** Uma linha das posições: um ativo (num portefólio, ou de todos) ou o dinheiro de uma moeda. */
export interface Holding_Row {
  key: string;
  type: 'position' | 'cash';
  asset: { id: string; name: string; assetClass: string; subClass: string; ticker: string | null; isin: string | null };
  category: Holding_Category;
  country: string | null;
  symbol: string | null;
  priceSymbol: string | null;
  priceMarket: { id: string; source: string; quote: string } | null;
  portfolio: { id: string; name: string; platform: Portfolio_Platform | null } | null;
  portfolioCount: number;
  quantity: number;
  goods: boolean;
  priced: boolean;
  // Na moeda pedida
  averageCost: number | null;
  close: number | null;
  cost: number;
  value: number;
  gain: number;
  gainPct: number | null;
  realized: number;
  change: number | null;
  changePct: number | null;
  share: number;
  // Na moeda dele
  native: {
    currency: Portfolio_Currency;
    close: number | null;
    closeDate: string | null;
    averageCost: number | null;
    averageCostCurrency: Portfolio_Currency;
  };
  exposureCurrency: string;
}

export interface Holdings {
  currency: Short_Currency;
  estimatedRates: number;
  rows: Holding_Row[];
  totals: { value: number; cost: number; gain: number; realized: number; change: number };
}

/** Tudo o que se tem: de todos os portefólios ou de um, uma linha por ativo (`merge`) ou por portefólio. */
export const useAllPositions = (currencyId: string, portfolioId: string, merge: boolean) =>
  usePortfolioGet<Holdings>(End_Points.Personal_Portfolio_All_Positions_Endpoint(), {
    currencyId,
    portfolioId: portfolioId || undefined,
    merge: String(merge),
  });

export interface Asset_Detail {
  asset: {
    id: string;
    name: string;
    ticker: string | null;
    isin: string | null;
    subClass: string;
    category: Holding_Category;
    goods: boolean;
  };
  market: { instrumentId: string; symbol: string; source: string; type: string; quote: string } | null;
  currency: Short_Currency;
  totals: {
    quantity: number;
    cost: number;
    value: number;
    gain: number;
    gainPct: number | null;
    averageCost: number | null;
    realized: number;
    dividends: number;
    close: number | null;
    native: Holding_Row['native'] | null;
    changePct: number | null;
    change: number;
  };
  positions: Holding_Row[];
  markers: { id: string; kind: 'buy' | 'sell'; time: number; quantity: number; price: number | null }[];
  // O que ainda se tem: desde a compra que abriu a posição, ao custo médio na moeda do mercado
  openPosition: { since: number; quantity: number; averagePrice: number } | null;
}

/** Um ativo: o gráfico, quanto se tem em cada portefólio, os dividendos e as compras e vendas. */
export const useAssetDetail = (assetId: string, currencyId: string) =>
  usePortfolioGet<Asset_Detail>(assetId ? End_Points.Personal_Portfolio_Asset_Endpoint(assetId) : null, { currencyId });

export interface Portfolio_Income {
  currency: Short_Currency;
  estimatedRates: number;
  totals: { year: number; last12: number; all: number; yieldPct: number | null; forecast12: number };
  months: { month: string; dividend: number; interest: number }[];
  forecast: { month: string; dividend: number; interest: number }[];
  sources: {
    key: string;
    kind: 'dividend' | 'interest';
    name: string;
    ticker: string | null;
    assetId: string | null;
    total: number;
    last12: number;
    count: number;
  }[];
}

/** Os dividendos e os juros (nulo sem moeda). */
export const usePortfolioIncome = (currencyId: string) =>
  usePortfolioGet<Portfolio_Income | null>(End_Points.Personal_Portfolio_Income_Endpoint(), { currencyId });

export interface Exposure_Group {
  key: string;
  value: number;
  pct: number;
}

export interface Portfolio_Analysis {
  currency: Short_Currency | null;
  months: { period: string; pct: number | null }[];
  years: { period: string; pct: number | null }[];
  drawdown: {
    series: { date: string; pct: number }[];
    current: number;
    max: {
      pct: number;
      peakDate: string;
      troughDate: string;
      recoveredDate: string | null;
      recoveryDays: number | null;
      lengthDays: number;
    } | null;
  };
  exposure: {
    total: number;
    byCurrency: Exposure_Group[];
    byCountry: Exposure_Group[];
    byCategory: Exposure_Group[];
    holdings: { id: string; name: string; ticker: string | null; category: string; value: number; pct: number }[];
  };
}

/** Os meses e os anos, as quedas e a exposição de hoje. */
export const usePortfolioAnalysis = (currencyId: string) =>
  usePortfolioGet<Portfolio_Analysis>(End_Points.Personal_Portfolio_Analysis_Endpoint(), { currencyId });
