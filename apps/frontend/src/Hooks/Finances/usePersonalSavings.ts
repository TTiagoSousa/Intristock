import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage } from '../useAsyncRequest';
import { PORTFOLIO_CHANGED_EVENT, type Portfolio_Currency } from './usePersonalPortfolio';

// As regras de uma conta poupança ou de um depósito a prazo (o banco): o motor grava os juros, os reforços
// programados e o fim do prazo sozinho, e cada um corrige-se à mão

export const SAVINGS_PRODUCTS = ['savings', 'term', 'term_topup', 'plan'] as const;
export const SAVINGS_UNITS = ['days', 'months'] as const;
export const SAVINGS_TOP_UPS = ['none', 'free', 'limited'] as const;
export const SAVINGS_WITHDRAWALS = ['free', 'partial', 'total_only', 'none'] as const;
export const SAVINGS_PENALTIES = ['none', 'all_interest', 'pct_interest', 'lower_rate'] as const;
export const SAVINGS_DAY_COUNTS = ['act_360', 'act_365', '30_360'] as const;
export const SAVINGS_MATURITY_TARGETS = ['stay', 'portfolio', 'out'] as const;

export type Savings_Product = (typeof SAVINGS_PRODUCTS)[number];
export type Savings_Unit = (typeof SAVINGS_UNITS)[number];

export interface Savings_Tier {
  upTo: number | null;
  ratePct: number;
}

export interface Savings_Rate {
  fromDate: string;
  kind: 'fixed' | 'variable';
  ratePct: number;
  spreadPct: number;
  indexTenor: number | null;
  reviewEveryMonths: number | null;
  tiers: Savings_Tier[] | null;
  tierMode: 'marginal' | 'whole';
}

export interface Savings_Contribution {
  id?: string;
  amount: number;
  everyMonths: number;
  day: number;
  fromDate: string;
  toDate: string | null;
  bankAccountId: string | null;
  active: boolean;
}

/** O que se grava (e o que volta, com a moeda e a última volta). */
export interface Savings_Plan_Body {
  product: Savings_Product;
  currencyId: string;
  bankAccountId: string | null;
  startDate: string;
  termLength: number | null;
  termUnit: Savings_Unit;
  renewal: 'none' | 'same_term';
  maxRenewals: number | null;
  maturityTarget: (typeof SAVINGS_MATURITY_TARGETS)[number];
  maturityPortfolioId: string | null;
  minOpening: number | null;
  minBalance: number | null;
  maxBalance: number | null;
  topUps: (typeof SAVINGS_TOP_UPS)[number];
  topUpMin: number | null;
  topUpMax: number | null;
  topUpTotalMax: number | null;
  topUpUntil: string | null;
  withdrawals: (typeof SAVINGS_WITHDRAWALS)[number];
  penalty: (typeof SAVINGS_PENALTIES)[number];
  penaltyValue: number | null;
  payEvery: number;
  payUnit: Savings_Unit;
  payDay: number | null;
  capitalize: boolean;
  capitalizeFrom: string | null;
  payoutTarget: 'portfolio' | 'out';
  payoutPortfolioId: string | null;
  dayCount: (typeof SAVINGS_DAY_COUNTS)[number];
  taxPct: number;
  /** Os juros ficam propostos no dia e só se gravam quando se confirma o que se recebeu */
  confirmPayments: boolean;
  generateFrom: string | null;
  rates: Savings_Rate[];
  contributions: Savings_Contribution[];
}

export interface Savings_Plan extends Savings_Plan_Body {
  portfolioId: string;
  currency: Portfolio_Currency;
  generateFrom: string;
  syncedAt: string | null;
  lastError: string | null;
}

export type Savings_Period_Status = 'auto' | 'edited' | 'skipped' | 'proposed' | 'confirmed';

/** Um período: o que o motor calculou e o que ficou gravado (corrigido ou não). */
export interface Savings_Period {
  key: string;
  kind: 'interest' | 'contribution' | 'maturity';
  date: string;
  startDate: string | null;
  ratePct: number | null;
  capitalized: boolean;
  computed: { gross: number; tax: number };
  recorded: { gross: number; tax: number; fee?: number } | null;
  periodId: string | null;
  status: Savings_Period_Status | null;
  before: boolean;
  future: boolean;
}

export interface Savings_Summary {
  balance: number;
  accrued: number;
  nextPayment: { date: string; gross: number; tax: number } | null;
  projected: { until: string; gross: number; net: number };
  termEnd: string | null;
  termStart: string | null;
  status: 'active' | 'matured';
  renewals: number;
  lastTerm: boolean | null;
  rate: Savings_Rate | null;
}

export interface Savings_View {
  plan: Savings_Plan | null;
  summary?: Savings_Summary;
  periods?: Savings_Period[];
  upcoming?: Savings_Period[];
  penalties?: { periodId: string; key: string; date: string; computed: number; recorded: number; status: string }[];
}

/** O que mudava nos períodos já gravados (o `dryRun`). */
export interface Savings_Change {
  key: string;
  kind: string;
  date: string;
  status: Savings_Period_Status | 'new';
  before: { gross: number; tax: number } | null;
  after: { gross: number; tax: number } | null;
}

export interface Savings_Dry_Run {
  saved: false;
  changes: Savings_Change[];
  summary: Omit<Savings_Summary, 'termStart' | 'renewals' | 'lastTerm' | 'rate'>;
  upcoming: { key: string; kind: string; date: string; gross: number; tax: number }[];
}

const changed = () => window.dispatchEvent(new Event(PORTFOLIO_CHANGED_EVENT));

export const savingsApi = {
  preview: async (portfolioId: string, body: Savings_Plan_Body) =>
    (await http.put<Savings_Dry_Run>(End_Points.Personal_Savings_Endpoint(portfolioId), body, { params: { dryRun: 'true' } })).data,
  save: async (portfolioId: string, body: Savings_Plan_Body) => {
    const { data } = await http.put<Savings_View>(End_Points.Personal_Savings_Endpoint(portfolioId), body);
    changed();
    return data;
  },
  remove: async (portfolioId: string) => {
    await http.delete(End_Points.Personal_Savings_Endpoint(portfolioId));
    changed();
  },
  resetPeriod: async (portfolioId: string, periodId: string) => {
    await http.post(`${End_Points.Personal_Savings_Endpoint(portfolioId)}/periods/${periodId}/reset`, {});
    changed();
  },
  // O que se recebeu num pagamento de juros: o bruto, a retenção e as despesas
  confirmPeriod: async (
    portfolioId: string,
    periodId: string,
    body: { gross: number; tax: number; fee: number; date: string },
  ) => {
    await http.post(`${End_Points.Personal_Savings_Endpoint(portfolioId)}/periods/${periodId}/confirm`, body);
    changed();
  },
  sync: async (portfolioId: string) => {
    await http.post(`${End_Points.Personal_Savings_Endpoint(portfolioId)}/sync`, {});
    changed();
  },
  updateTransaction: async (
    portfolioId: string,
    transactionId: string,
    body: { amount?: number; date?: string; at?: string | null; notes?: string | null },
  ) => {
    await http.patch(End_Points.Personal_Portfolio_Transaction_Endpoint(portfolioId, transactionId), body);
    changed();
  },
  deleteTransaction: async (portfolioId: string, transactionId: string) => {
    await http.delete(End_Points.Personal_Portfolio_Transaction_Endpoint(portfolioId, transactionId));
    changed();
  },
};

/** A conta poupança de um portefólio; volta a pedir-se quando o portefólio muda. */
export const useSavingsPlan = (portfolioId: string) => {
  const [data, setData] = useState<Savings_View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  // Outro portefólio: as regras do de antes não ficam à vista
  const [loadedId, setLoadedId] = useState(portfolioId);
  if (loadedId !== portfolioId) {
    setLoadedId(portfolioId);
    setData(null);
    setError(null);
  }

  useEffect(() => {
    const refresh = () => setVersion((value) => value + 1);
    window.addEventListener(PORTFOLIO_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(PORTFOLIO_CHANGED_EVENT, refresh);
  }, []);

  useEffect(() => {
    let cancelled = false;
    http
      .get<Savings_View>(End_Points.Personal_Savings_Endpoint(portfolioId))
      .then(({ data: view }) => {
        if (cancelled) return;
        setData(view);
        setError(null);
      })
      .catch((reason) => !cancelled && setError(getErrorMessage(reason)));
    return () => {
      cancelled = true;
    };
  }, [portfolioId, version]);

  return { data, error };
};

/** Uma transação que se corrige ou apaga aqui: o dinheiro de um portefólio manual (não a perna de uma compra). */
export const isEditableCash = (tx: {
  connectionId?: string | null;
  kind: string;
  asset: { subClass: string };
  instrument: unknown;
  externalType: string | null;
  savingsPeriod?: { id: string } | null;
  portfolio?: { source: string };
}, source?: string) => {
  // As importadas de uma corretora não se corrigem (mudam só de portefólio)
  if ((source ?? tx.portfolio?.source) === 'api' || tx.connectionId) return false;
  if (tx.asset.subClass !== 'cash' || tx.externalType === 'in_kind') return false;
  const cashKind = ['deposit', 'withdrawal', 'interest', 'fee', 'tax'].includes(tx.kind);
  const savingsTransfer = !!tx.savingsPeriod && (tx.kind === 'transfer_in' || tx.kind === 'transfer_out');
  return (cashKind || savingsTransfer) && (!tx.instrument || !!tx.savingsPeriod);
};
