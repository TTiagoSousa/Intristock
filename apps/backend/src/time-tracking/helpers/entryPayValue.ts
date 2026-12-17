import { RatedEntry } from '../repositories/time-tracking-repository';
import { entryBillable, entryRate } from './entryValue';

/**
 * O preço por hora que a empresa paga a quem fez o registo, por esta ordem: a % da pessoa no
 * cliente do registo, o preço fixo da pessoa (`payRate`), a % geral dela (`payPct`) ou, sem nada,
 * o valor das horas todo (100%). As % são do valor das horas (o preço do cliente; os não
 * faturáveis valem 0).
 */
export function entryPayRate(entry: RatedEntry) {
  const person = entry.person;
  const value = entryBillable(entry) ? (entryRate(entry) ?? 0) : 0;
  if (person?.clientPayPct !== null && person?.clientPayPct !== undefined) return (value * person.clientPayPct) / 100;
  if (person?.payRate !== null && person?.payRate !== undefined) return person.payRate;
  if (person?.payPct !== null && person?.payPct !== undefined) return (value * person.payPct) / 100;
  return value;
}

/**
 * O que um registo vale para quem o fez (o que a empresa lhe paga, `entryPayRate`).
 * O por pagar é o que ainda não está nos pagamentos à pessoa; o líquido tira a retenção dela.
 */
export function entryPayValue(entry: RatedEntry) {
  const rate = entryPayRate(entry);
  const paidSeconds = Math.min(entry.payoutSeconds, entry.seconds);
  const unpaidSeconds = entry.seconds - paidSeconds;
  const withholdingPct = entry.person?.payWithholdingPct ?? null;
  // Exato, como no `entryValue`: quem soma arredonda o total
  const unpaidAmount = (unpaidSeconds / 3600) * rate;
  return {
    rate,
    paidSeconds,
    unpaidSeconds,
    unpaidAmount,
    withholdingPct,
    unpaidNet: unpaidAmount * (1 - (withholdingPct ?? 0) / 100),
  };
}
