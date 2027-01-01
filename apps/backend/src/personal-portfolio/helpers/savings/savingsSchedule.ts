// O motor das contas poupança e dos depósitos: a partir das regras, das taxas, dos reforços programados e das
// transações que não vêm dele, conta dia a dia o saldo e os juros de cada período, os reforços e o fim do prazo.
// É puro (sem base de dados): o mesmo cálculo serve para gravar, para mostrar a diferença antes de mudar as regras e
// para as projeções.

export const SAVINGS_PRODUCTS = ['savings', 'term', 'term_topup', 'plan'] as const;
export const SAVINGS_DAY_COUNTS = ['act_360', 'act_365', '30_360'] as const;
export const SAVINGS_TOP_UPS = ['none', 'free', 'limited'] as const;
export const SAVINGS_WITHDRAWALS = ['free', 'partial', 'total_only', 'none'] as const;
export const SAVINGS_PENALTIES = ['none', 'all_interest', 'pct_interest', 'lower_rate'] as const;
export const SAVINGS_TARGETS = ['stay', 'portfolio', 'out'] as const;
export const SAVINGS_RENEWALS = ['none', 'same_term'] as const;
export const SAVINGS_UNITS = ['days', 'months'] as const;

export type SavingsDayCount = (typeof SAVINGS_DAY_COUNTS)[number];
export type SavingsTarget = (typeof SAVINGS_TARGETS)[number];
export type SavingsUnit = (typeof SAVINGS_UNITS)[number];

/** As regras que o motor lê (as datas em YYYY-MM-DD). */
export type SavingsTerms = {
  startDate: string;
  /** O prazo em `termUnit` (sem ele, sem prazo). */
  termLength: number | null;
  termUnit: SavingsUnit;
  renewal: 'none' | 'same_term';
  /** Quantas vezes renova no máximo (nulo = sem limite). */
  maxRenewals: number | null;
  /** De quanto em quanto tempo (em `payUnit`) se pagam os juros; 0 = só no fim do prazo. */
  payEvery: number;
  payUnit: SavingsUnit;
  /** O dia do mês em que se pagam, em meses (sem ele, o do início do prazo). */
  payDay: number | null;
  capitalize: boolean;
  /** Com capitalização, só os juros pagos a partir deste dia ficam na conta (nulo = todos). */
  capitalizeFrom: string | null;
  /** Sem capitalização, para onde vão os juros: outro portefólio ou para fora. */
  payoutTarget: SavingsTarget;
  dayCount: SavingsDayCount;
  taxPct: number;
  /** No fim do prazo sem renovação: fica, vai para outro portefólio ou sai. */
  maturityTarget: SavingsTarget;
  /** Daqui em diante grava-se (o de antes já está registado à mão). */
  generateFrom: string;
};

export type SavingsTier = { upTo: number | null; ratePct: number };

/** Uma taxa, a partir de um dia. A variável é o indexante (a Euribor) mais o spread, nunca abaixo de 0. */
export type SavingsRate = {
  fromDate: string;
  kind: 'fixed' | 'variable';
  ratePct: number;
  spreadPct: number;
  tiers: SavingsTier[] | null;
  /** marginal: cada escalão só na parte dele; whole: a taxa do escalão vale para o saldo todo. */
  tierMode: 'marginal' | 'whole';
};

export type SavingsContribution = {
  id: string;
  amount: number;
  everyMonths: number;
  day: number;
  fromDate: string;
  toDate: string | null;
  active: boolean;
};

/** Um movimento que não vem do motor (os depósitos, levantamentos, comissões à mão), com sinal. */
export type SavingsMove = { date: string; amount: number };

/** Um período já gravado: o estado e, corrigido, o valor que ficou. */
export type StoredSavingsPeriod = {
  key: string;
  /** `proposed`: à espera de confirmação (conta o calculado); `confirmed`: o que a pessoa disse que recebeu. */
  status: 'auto' | 'edited' | 'skipped' | 'proposed' | 'confirmed';
  /** Nos juros, o bruto e o imposto que ficaram; nos reforços e no fim do prazo, o valor. */
  gross: number;
  tax: number;
  /** Nos juros confirmados, as despesas do recebimento (uma comissão): também saem do saldo. */
  fee?: number;
};

export type SavingsEvent = {
  key: string;
  kind: 'interest' | 'contribution' | 'maturity';
  /** O dia em que acontece (nos juros, o do pagamento). */
  date: string;
  /** Nos juros, o primeiro dia do período. */
  startDate: string | null;
  /** O que o motor calcula: o bruto dos juros, ou o valor do reforço ou do fim do prazo. */
  gross: number;
  tax: number;
  /** A taxa média anual do período (só nos juros). */
  ratePct: number | null;
  /** Nos juros: ficam na conta (capitalizados) ou saem no mesmo dia. */
  capitalized: boolean;
  /** O que conta para o saldo: o calculado, o corrigido ou nada (apagado). */
  effectiveGross: number;
  effectiveTax: number;
  /** Antes do `generateFrom`: não se grava. */
  before: boolean;
  /** Depois de hoje: só projeção. */
  future: boolean;
};

export type SavingsSchedule = {
  events: SavingsEvent[];
  /** O saldo no fim de hoje. */
  balance: number;
  /** Os juros brutos que já correram desde o último pagamento e ainda não se pagaram. */
  accrued: number;
  /** O próximo pagamento de juros (a projeção, sem mais movimentos do que os programados). */
  nextPayment: { date: string; gross: number; tax: number } | null;
  /** Os juros brutos e líquidos projetados até ao fim do prazo (sem prazo, os próximos 12 meses). */
  projected: { until: string; gross: number; net: number };
  /** O fim do prazo em curso (com renovação, o do prazo de agora). */
  termEnd: string | null;
  /** active: a render · matured: o prazo acabou sem renovação. */
  status: 'active' | 'matured';
};

const DAY_MS = 86_400_000;
export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const dayIndex = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const isoOf = (index: number) => new Date(index * DAY_MS).toISOString().slice(0, 10);
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** Um dia N meses depois de `iso`, no dia `day` (sem ele, o mesmo), encostado ao fim nos meses curtos. */
export function addMonthsIso(iso: string, months: number, day?: number | null) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  return isoOf(Math.floor(Date.UTC(year, month, Math.min(day ?? d, daysInMonth(year, month))) / DAY_MS));
}

/** Um dia N dias ou N meses depois de `iso` (nos meses, no dia `day`). */
export function addPeriodIso(iso: string, length: number, unit: SavingsUnit, day?: number | null) {
  return unit === 'days' ? isoOf(dayIndex(iso) + length) : addMonthsIso(iso, length, day);
}

/** Os juros deste dia ficam na conta? */
export const capitalizesOn = (terms: SavingsTerms, iso: string) =>
  terms.capitalize && (!terms.capitalizeFrom || iso >= terms.capitalizeFrom);

/** Renova-se depois de já ter renovado `renewals` vezes? */
const renews = (terms: SavingsTerms, renewals: number) =>
  terms.renewal === 'same_term' && (terms.maxRenewals === null || renewals < terms.maxRenewals);

/** O prazo em que cai `iso`: o início, o fim e quantas renovações já houve (sem prazo, nulo). */
export function termAt(terms: SavingsTerms, iso: string) {
  if (!terms.termLength || terms.termLength <= 0) return null;
  let start = terms.startDate;
  let end = addPeriodIso(start, terms.termLength, terms.termUnit);
  let renewals = 0;
  while (end <= iso && renews(terms, renewals)) {
    start = end;
    end = addPeriodIso(start, terms.termLength, terms.termUnit);
    renewals++;
  }
  return { start, end, renewals };
}

/** A taxa que vale num dia (a última que começou até ele), ou nula. */
export function rateOn(rates: SavingsRate[], iso: string): SavingsRate | null {
  let found: SavingsRate | null = null;
  for (const rate of rates) if (rate.fromDate <= iso && (!found || rate.fromDate >= found.fromDate)) found = rate;
  return found;
}

/** A taxa anual (em %) de uma taxa, sem escalões: a fixa ou o indexante + o spread, nunca negativa. */
export const baseRatePct = (rate: SavingsRate) =>
  Math.max(0, rate.kind === 'variable' ? rate.ratePct + rate.spreadPct : rate.ratePct);

/** Os juros anuais (em dinheiro, ainda sem dividir pelos dias) de um saldo com uma taxa. */
export function annualInterest(rate: SavingsRate | null, balance: number) {
  if (!rate || balance <= 0) return 0;
  const tiers = (rate.tiers ?? []).filter((tier) => tier.upTo === null || tier.upTo > 0);
  if (!tiers.length) return (balance * baseRatePct(rate)) / 100;
  const sorted = [...tiers].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
  if (rate.tierMode === 'whole') {
    const tier = sorted.find((t) => t.upTo === null || balance <= t.upTo) ?? sorted[sorted.length - 1];
    return (balance * Math.max(0, tier.ratePct)) / 100;
  }
  let interest = 0;
  let floor = 0;
  for (const tier of sorted) {
    const ceiling = tier.upTo ?? Infinity;
    const part = Math.min(balance, ceiling) - floor;
    if (part > 0) interest += (part * Math.max(0, tier.ratePct)) / 100;
    floor = ceiling;
    if (balance <= ceiling) break;
  }
  return interest;
}

/** Quanto conta um dia na convenção: no 30/360 cada mês vale 30 dias, por isso um dia vale 30 ÷ os dias do mês. */
function dayWeight(dayCount: SavingsDayCount, index: number) {
  if (dayCount !== '30_360') return 1 / (dayCount === 'act_365' ? 365 : 360);
  const date = new Date(index * DAY_MS);
  return 30 / daysInMonth(date.getUTCFullYear(), date.getUTCMonth()) / 360;
}

/** Os dias de reforço de um reforço programado até `lastIso` (inclusive). */
function contributionDates(contribution: SavingsContribution, lastIso: string) {
  const dates: string[] = [];
  if (!contribution.active || contribution.amount <= 0 || contribution.everyMonths < 1) return dates;
  for (let i = 0; i < 1200; i++) {
    const date = addMonthsIso(contribution.fromDate, i * contribution.everyMonths, contribution.day);
    if (date < contribution.fromDate) continue;
    if (date > lastIso || (contribution.toDate && date > contribution.toDate)) break;
    dates.push(date);
  }
  return dates;
}

/**
 * Conta a conta dia a dia, do início ao fim da projeção. Em cada dia: primeiro fecha o período de juros que acaba
 * nesse dia (os juros entram nesse dia e rendem a partir dele, com capitalização), depois o fim do prazo, depois os
 * movimentos e os reforços do dia, e por fim o dia rende com o saldo que ficou. Um depósito rende desde o dia em que
 * entra; um levantamento deixa de render nesse dia.
 */
export function buildSavingsSchedule(input: {
  terms: SavingsTerms;
  rates: SavingsRate[];
  contributions: SavingsContribution[];
  moves: SavingsMove[];
  stored: StoredSavingsPeriod[];
  today: string;
}): SavingsSchedule {
  const { terms, rates, contributions, moves, today } = input;
  const stored = new Map(input.stored.map((period) => [period.key, period]));
  const start = dayIndex(terms.startDate);
  const todayIndex = dayIndex(today);

  // O fim de cada prazo (com renovação, repetem-se); sem prazo, nenhum
  const term = terms.termLength && terms.termLength > 0 ? terms.termLength : null;
  const termEndOf = (termStart: string) => (term ? addPeriodIso(termStart, term, terms.termUnit) : null);

  // A projeção: até ao fim do prazo de hoje, ou 12 meses (sem prazo); nunca antes de hoje
  let horizonIso = addMonthsIso(today, 12);
  {
    const current = termAt(terms, today);
    if (current) horizonIso = current.end < today ? today : current.end;
  }
  const horizon = dayIndex(horizonIso);

  // Os movimentos por dia (os de antes do início contam no primeiro dia)
  const movesByDay = new Map<number, number>();
  let opening = 0;
  for (const move of moves) {
    const index = dayIndex(move.date);
    if (index < start) opening += move.amount;
    else movesByDay.set(index, (movesByDay.get(index) ?? 0) + move.amount);
  }

  // Os reforços programados por dia
  const contributionsByDay = new Map<number, { key: string; amount: number; date: string }[]>();
  for (const contribution of contributions)
    for (const date of contributionDates(contribution, horizonIso)) {
      if (date < terms.startDate) continue;
      const list = contributionsByDay.get(dayIndex(date)) ?? [];
      list.push({ key: `contribution:${contribution.id}:${date}`, amount: contribution.amount, date });
      contributionsByDay.set(dayIndex(date), list);
    }

  const events: SavingsEvent[] = [];
  const effective = (key: string, gross: number, tax: number) => {
    const saved = stored.get(key);
    if (!saved || saved.status === 'auto' || saved.status === 'proposed') return { gross, tax, fee: 0 };
    if (saved.status === 'skipped') return { gross: 0, tax: 0, fee: 0 };
    return { gross: saved.gross, tax: saved.tax, fee: saved.fee ?? 0 };
  };
  const flags = (date: string) => ({ before: date < terms.generateFrom, future: date > today });

  let balance = opening;
  let termStart = terms.startDate;
  let termEnd = termEndOf(termStart);
  let renewals = 0;
  let matured = false;
  // O período de juros em curso
  let periodStart = terms.startDate;
  let accrued = 0;
  let rateDays = 0;
  let rateSum = 0;
  let payIndex = 1;
  const nextPayDate = () =>
    terms.payEvery > 0 ? addPeriodIso(termStart, payIndex * terms.payEvery, terms.payUnit, terms.payDay) : null;
  let payDate = nextPayDate();
  let balanceToday = balance;
  let accruedToday = 0;
  let statusToday: 'active' | 'matured' = 'active';
  let termEndToday: string | null = termEnd;

  const closePeriod = (dateIso: string) => {
    const gross = round2(accrued);
    if (gross > 0 || stored.has(`interest:${dateIso}`)) {
      const tax = round2((gross * terms.taxPct) / 100);
      const key = `interest:${dateIso}`;
      const eff = effective(key, gross, tax);
      const capitalized = capitalizesOn(terms, dateIso);
      events.push({
        key,
        kind: 'interest',
        date: dateIso,
        startDate: periodStart,
        gross,
        tax,
        ratePct: rateDays ? Math.round((rateSum / rateDays) * 10_000) / 10_000 : null,
        capitalized,
        effectiveGross: eff.gross,
        effectiveTax: eff.tax,
        ...flags(dateIso),
      });
      // Antes do `generateFrom` os juros já estão nos movimentos à mão; sem capitalização saem no mesmo dia
      if (dateIso >= terms.generateFrom && capitalized) balance += eff.gross - eff.tax - eff.fee;
    }
    periodStart = dateIso;
    accrued = 0;
    rateDays = 0;
    rateSum = 0;
  };

  for (let day = start; day <= horizon; day++) {
    const iso = isoOf(day);

    if (!matured) {
      // 1. O pagamento dos juros (no dia do pagamento, ou no fim do prazo)
      const atTermEnd = termEnd !== null && iso === termEnd;
      if ((payDate && iso >= payDate) || atTermEnd) {
        closePeriod(iso);
        while (payDate && payDate <= iso) {
          payIndex++;
          payDate = nextPayDate();
        }
      }

      // 2. O fim do prazo: renova (um prazo novo, os pagamentos contam a partir dele) ou acaba
      if (atTermEnd) {
        if (renews(terms, renewals)) {
          renewals++;
          termStart = iso;
          termEnd = termEndOf(termStart);
          payIndex = 1;
          payDate = nextPayDate();
        } else {
          matured = true;
          if (terms.maturityTarget !== 'stay') {
            const key = `maturity:${iso}`;
            const amount = round2(Math.max(0, balance + (movesByDay.get(day) ?? 0)));
            const eff = effective(key, amount, 0);
            events.push({
              key,
              kind: 'maturity',
              date: iso,
              startDate: null,
              gross: amount,
              tax: 0,
              ratePct: null,
              capitalized: false,
              effectiveGross: eff.gross,
              effectiveTax: 0,
              ...flags(iso),
            });
            if (iso >= terms.generateFrom) balance -= eff.gross;
          }
        }
      }
    }

    // 3. Os movimentos e os reforços do dia
    balance += movesByDay.get(day) ?? 0;
    if (!matured)
      for (const contribution of contributionsByDay.get(day) ?? []) {
        const amount = round2(contribution.amount);
        const eff = effective(contribution.key, amount, 0);
        events.push({
          key: contribution.key,
          kind: 'contribution',
          date: contribution.date,
          startDate: null,
          gross: amount,
          tax: 0,
          ratePct: null,
          capitalized: false,
          effectiveGross: eff.gross,
          effectiveTax: 0,
          ...flags(contribution.date),
        });
        if (contribution.date >= terms.generateFrom) balance += eff.gross;
      }

    // 4. O dia rende (depois do fim do prazo sem renovação, já não)
    if (!matured) {
      const rate = rateOn(rates, iso);
      accrued += annualInterest(rate, balance) * dayWeight(terms.dayCount, day);
      if (rate && balance > 0) {
        rateSum += (annualInterest(rate, balance) / balance) * 100;
        rateDays++;
      }
    }

    if (day === todayIndex) {
      balanceToday = balance;
      accruedToday = accrued;
      statusToday = matured ? 'matured' : 'active';
      termEndToday = termEnd;
    }
  }
  if (todayIndex < start) balanceToday = opening;

  const futureInterest = events.filter((e) => e.kind === 'interest' && e.future);
  const next = futureInterest[0] ?? null;
  return {
    events,
    balance: round2(balanceToday),
    accrued: round2(accruedToday),
    nextPayment: next ? { date: next.date, gross: next.gross, tax: next.tax } : null,
    projected: {
      until: horizonIso,
      gross: round2(futureInterest.reduce((sum, e) => sum + e.gross, 0)),
      net: round2(futureInterest.reduce((sum, e) => sum + e.gross - e.tax, 0)),
    },
    termEnd: termEndToday,
    status: statusToday,
  };
}

/**
 * A penalização de um levantamento antes do fim do prazo: os juros brutos que o valor levantado rendeu no período de
 * pagamento em curso deste prazo,
 * contados dia a dia com a taxa de cada dia (sem escalões: a do saldo levantado), vezes o que a regra tira — todos, uma
 * % deles, ou a diferença para uma taxa mais baixa. É uma estimativa (o valor pode ter entrado depois do início do
 * prazo); fica como uma comissão que se corrige.
 */
export function earlyWithdrawalPenalty(input: {
  terms: SavingsTerms;
  rates: SavingsRate[];
  penalty: 'none' | 'all_interest' | 'pct_interest' | 'lower_rate';
  penaltyValue: number | null;
  date: string;
  amount: number;
}) {
  const { terms, rates, penalty, penaltyValue, date, amount } = input;
  const term = termAt(terms, date);
  if (penalty === 'none' || !term || amount <= 0) return 0;
  if (date < term.start || date >= term.end) return 0;
  // Os juros do período de pagamento em curso (os já pagos não se perdem)
  let from = term.start;
  if (terms.payEvery > 0)
    for (let i = 1; i < 10_000; i++) {
      const pay = addPeriodIso(term.start, i * terms.payEvery, terms.payUnit, terms.payDay);
      if (pay > date || pay >= term.end) break;
      from = pay;
    }
  let lost = 0;
  for (let day = dayIndex(from); day < dayIndex(date); day++) {
    const rate = rateOn(rates, isoOf(day));
    const pct = rate ? (annualInterest(rate, amount) / amount) * 100 : 0;
    const kept = penalty === 'lower_rate' ? Math.min(pct, Math.max(0, penaltyValue ?? 0)) : 0;
    const share = penalty === 'pct_interest' ? Math.min(100, Math.max(0, penaltyValue ?? 0)) / 100 : 1;
    lost += ((amount * (pct - kept)) / 100) * dayWeight(terms.dayCount, day) * share;
  }
  return round2(lost);
}
