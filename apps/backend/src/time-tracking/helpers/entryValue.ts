import { ClientRate, RatedEntry } from '../repositories/time-tracking-repository';
import { DEFAULT_TIMEZONE, localDay } from './localDay';

/**
 * O preço do cliente num dia (YYYY-MM-DD): o último com data até esse dia; antes do primeiro, o
 * preço sem data do cliente. Os preços vêm do mais antigo ao mais recente.
 */
export function clientRateOn(day: string, base: number | null, rates: ClientRate[] = []): number | null {
  let rate = base;
  for (const row of rates) {
    if (row.fromDate > day) break;
    rate = row.hourlyRate;
  }
  return rate;
}

/**
 * O preço por hora de um registo: o do cliente aqui no IntriStock no dia do registo (em Lisboa),
 * senão o do projeto na app, senão o da pessoa (que já traz o da organização). Sem nenhum, nulo.
 */
export function entryRate(entry: RatedEntry): number | null {
  const client = entry.client
    ? clientRateOn(localDay(entry.start, DEFAULT_TIMEZONE), entry.client.hourlyRate, entry.client.rates)
    : null;
  return client ?? entry.project?.billableRate ?? entry.person?.billableRate ?? null;
}

/** Se o registo conta para o valor: faturável, num projeto faturável e de um cliente que se cobra. */
export function entryBillable(entry: RatedEntry): boolean {
  return entry.billable && (entry.project?.isBillable ?? true) && entry.client?.billing !== 'none';
}

/**
 * O que um registo vale e quanto disso está pago e por pagar (pelas horas pagas nas
 * alocações). Os não faturáveis valem 0, mas as horas contam. Os valores vão exatos, sem
 * arredondar: quem soma arredonda só o total (somar os cêntimos de cada registo dá cêntimos a mais
 * ou a menos contra o que se paga).
 */
export function entryValue(entry: RatedEntry) {
  const rate = entryBillable(entry) ? (entryRate(entry) ?? 0) : 0;
  const paidSeconds = Math.min(entry.paidSeconds, entry.seconds);
  const unpaidSeconds = entry.seconds - paidSeconds;
  return {
    rate,
    seconds: entry.seconds,
    paidSeconds,
    unpaidSeconds,
    amount: (entry.seconds / 3600) * rate,
    paidAmount: (paidSeconds / 3600) * rate,
    unpaidAmount: (unpaidSeconds / 3600) * rate,
  };
}
