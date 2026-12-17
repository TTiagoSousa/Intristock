import { RatedEntry } from '../repositories/time-tracking-repository';
import { entryPayValue } from './entryPayValue';
import { localDay, DEFAULT_TIMEZONE } from './localDay';
import { PaymentEstimate, endOfNextMonth } from './clientPaymentEstimator';

const round = (value: number) => Math.round(value * 100) / 100;

export type TimeTrackingIncomeDue = {
  company: { id: string; name: string; slug: string };
  // `hours`: as horas que o cliente já pagou à empresa (pode pagar-se já à pessoa);
  // `hours_client`: as que o cliente ainda não pagou (uma linha por cliente)
  part: 'hours' | 'hours_client';
  // O cliente de que se está à espera (só nas `hours_client`)
  client: { id: string; name: string } | null;
  // YYYY-MM
  period: string;
  // Nas `hours`, o último dia do mês (o mês em que se ganhou); nas `hours_client`, quando se
  // prevê que o cliente pague (a última das horas do grupo)
  date: string;
  // Quando passa a estar em atraso: nas `hours`, o último dia do mês seguinte (as horas de um mês
  // pagam-se no seguinte); nas `hours_client`, a data prevista
  dueDate: string;
  // Nas `hours_client`: a data vem dos pagamentos anteriores do cliente (falso = o fim do mês seguinte)
  estimated: boolean;
  seconds: number;
  grossAmount: number;
  withholdingPct: number | null;
  netAmount: number;
  currency: { id: string; shortCode: string; symbol: string; rate: number };
};

type Group = TimeTrackingIncomeDue & { rates: Set<number | null> };

/**
 * As horas por pagar de uma pessoa (nas empresas em que ela é a pessoa de uma app de horas),
 * por empresa e mês, entre `firstMonth` e `lastMonth` (YYYY-MM): quem paga à pessoa é a empresa,
 * por isso o que se espera é dela. As horas que a empresa ainda não lhe pagou, ao preço dela
 * (`entryPayValue`: a % no cliente, o preço fixo, a % geral ou o valor todo), e o líquido com a
 * retenção. Cada mês divide-se no que o cliente já pagou à empresa (`hours`; os pagamentos à pessoa
 * gastam primeiro esta parte) e no que falta o cliente pagar (`hours_client`, por cliente, com a
 * data prevista de `estimate`). Calcula-se ao ler; pagar-lhe no banco de horas tira-as daqui.
 */
export function listTimeTrackingIncomesDue(
  entries: (RatedEntry & {
    company: TimeTrackingIncomeDue['company'];
    currency: TimeTrackingIncomeDue['currency'];
  })[],
  firstMonth: string,
  lastMonth: string,
  estimate?: (clientId: string | null, entryDay: string) => PaymentEstimate,
): TimeTrackingIncomeDue[] {
  const groups = new Map<string, Group>();
  const add = (
    key: string,
    base: Omit<Group, 'seconds' | 'grossAmount' | 'netAmount' | 'rates'>,
    seconds: number,
    rate: number,
    withholdingPct: number | null,
  ) => {
    const group = groups.get(key) ?? {
      ...base,
      rates: new Set<number | null>(),
      seconds: 0,
      grossAmount: 0,
      netAmount: 0,
    };
    const amount = (seconds / 3600) * rate;
    group.seconds += seconds;
    group.grossAmount += amount;
    group.netAmount += amount * (1 - (withholdingPct ?? 0) / 100);
    group.rates.add(withholdingPct);
    if (base.date > group.date) {
      group.date = base.date;
      group.dueDate = base.dueDate;
    }
    group.estimated = group.estimated && base.estimated;
    groups.set(key, group);
  };

  for (const entry of entries) {
    // O que a empresa ainda não pagou a esta pessoa (não o que o cliente pagou à empresa)
    const value = entryPayValue(entry);
    if (value.unpaidAmount <= 0) continue;
    const day = localDay(entry.start, DEFAULT_TIMEZONE);
    const period = day.slice(0, 7);
    if (period < firstMonth || period > lastMonth) continue;
    // O que o cliente já pagou e ainda não foi para a pessoa; o resto está à espera do cliente
    const clientPaid = Math.min(entry.paidSeconds, entry.seconds);
    const ready = Math.min(
      value.unpaidSeconds,
      Math.max(0, clientPaid - value.paidSeconds),
    );
    const waiting = value.unpaidSeconds - ready;
    const monthEnd = `${period}-${String(new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}`;
    // A moeda entra na chave: duas ligações da mesma empresa podem ter moedas diferentes
    const key = `${entry.company.id}|${entry.currency.id}|${period}`;
    const common = {
      company: entry.company,
      period,
      withholdingPct: value.withholdingPct,
      currency: entry.currency,
    };
    if (ready > 0) {
      add(
        `${key}|ready`,
        {
          ...common,
          part: 'hours',
          client: null,
          date: monthEnd,
          dueDate: endOfNextMonth(day),
          estimated: false,
        },
        ready,
        value.rate,
        value.withholdingPct,
      );
    }
    if (waiting > 0) {
      const projected = estimate?.(entry.clientId, day) ?? {
        date: endOfNextMonth(day),
        estimated: false,
      };
      add(
        `${key}|client|${entry.clientId ?? ''}`,
        {
          ...common,
          part: 'hours_client',
          client: entry.client
            ? { id: entry.client.id, name: entry.client.name }
            : null,
          date: projected.date,
          dueDate: projected.date,
          estimated: projected.estimated,
        },
        waiting,
        value.rate,
        value.withholdingPct,
      );
    }
  }
  return [...groups.values()]
    .map(({ rates, ...group }) => ({
      ...group,
      grossAmount: round(group.grossAmount),
      netAmount: round(group.netAmount),
      withholdingPct: rates.size === 1 ? [...rates][0] : null,
    }))
    .filter((group) => group.grossAmount > 0);
}
