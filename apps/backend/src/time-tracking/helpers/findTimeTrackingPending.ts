import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaTimeTrackingRepository } from '../repositories/prisma/prisma-time-tracking-repository';
import { RatedEntry } from '../repositories/time-tracking-repository';
import { assertTimesheetAccess } from './assertTimesheetAccess';
import { entryValue } from './entryValue';
import { entryPayValue } from './entryPayValue';
import { localDay, resolveTimezone } from './localDay';

const round = (value: number) => Math.round(value * 100) / 100;

type Slot = { key: string; from: string; to: string; seconds: number; amount: number; entries: number };

// Junta um registo ao seu grupo: as datas do primeiro ao último, as horas e o valor por pagar
function add(slots: Map<string, Slot>, key: string, day: string, seconds: number, amount: number) {
  const slot = slots.get(key) ?? { key, from: day, to: day, seconds: 0, amount: 0, entries: 0 };
  if (day < slot.from) slot.from = day;
  if (day > slot.to) slot.to = day;
  slot.seconds += seconds;
  slot.amount += amount;
  slot.entries++;
  slots.set(key, slot);
}

/**
 * O que está pendente no banco de horas, para os Pagamentos da empresa. Por receber: o que cada
 * cliente ainda não pagou das horas que se cobram — um por mês nos que pagam ao mês
 * (`billingCycle` monthly), um só com todas as horas nos que pagam pelas horas. Por pagar: as horas
 * que a empresa ainda não pagou a cada pessoa, por mês. Os dias e os meses contam-se no fuso `tz`.
 * Pagar uma parte (duas semanas) tira essas horas do pendente; o resto continua.
 */
export async function findTimeTrackingPending(
  userId: string,
  companyId: string,
  tz: string | undefined,
  repository: PrismaTimeTrackingRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertTimesheetAccess(userId, companyId, companyRepository, false);
  const timeZone = resolveTimezone(tz);
  const [connections, clients, unpaid, unpaidPayout, people] = await Promise.all([
    repository.findConnections(companyId),
    repository.findClients(companyId),
    repository.findUnpaidEntries({ companyId }),
    repository.findUnpaidPayoutEntries(companyId),
    repository.findPeople(companyId),
  ]);
  const currencyOf = new Map(connections.map((row) => [row.id, row.currency]));
  const clientById = new Map(clients.map((row) => [row.id, row]));
  const personById = new Map(people.map((row) => [row.id, row]));
  const dayOf = (entry: RatedEntry) => localDay(entry.start, timeZone);

  const receivableSlots = new Map<string, Slot>();
  for (const entry of unpaid) {
    const client = entry.clientId ? clientById.get(entry.clientId) : undefined;
    if (!client) continue;
    const value = entryValue(entry);
    if (value.unpaidSeconds <= 0) continue;
    const day = dayOf(entry);
    const period = client.billingCycle === 'monthly' ? day.slice(0, 7) : '';
    add(receivableSlots, `${client.id}|${period}`, day, value.unpaidSeconds, value.unpaidAmount);
  }
  const receivables = [...receivableSlots.values()]
    .map((slot) => {
      const [clientId, period] = slot.key.split('|');
      const client = clientById.get(clientId)!;
      const withholdingPct =
        client.billing === 'freelance' && client.withholdingPct !== null ? Number(client.withholdingPct) : null;
      const amount = round(slot.amount);
      return {
        clientId,
        clientName: client.name,
        supplier: client.supplier,
        cycle: client.billingCycle,
        period: period || null,
        from: slot.from,
        to: slot.to,
        seconds: slot.seconds,
        entries: slot.entries,
        amount,
        withholdingPct,
        netAmount: round(amount * (1 - (withholdingPct ?? 0) / 100)),
        currency: currencyOf.get(client.connectionId) ?? null,
      };
    })
    .sort((a, b) => a.from.localeCompare(b.from) || a.clientName.localeCompare(b.clientName));

  const payableSlots = new Map<string, Slot>();
  for (const entry of unpaidPayout) {
    if (!entry.personId) continue;
    const value = entryPayValue(entry);
    if (value.unpaidSeconds <= 0) continue;
    const day = dayOf(entry);
    add(payableSlots, `${entry.personId}|${day.slice(0, 7)}`, day, value.unpaidSeconds, value.unpaidAmount);
  }
  const payables = [...payableSlots.values()]
    .map((slot) => {
      const [personId, period] = slot.key.split('|');
      const person = personById.get(personId);
      const withholdingPct = person?.payWithholdingPct === null || person?.payWithholdingPct === undefined ? null : Number(person.payWithholdingPct);
      const amount = round(slot.amount);
      return {
        personId,
        personName: person?.name ?? '',
        // Sem membro nem dono ligado não se grava o pagamento: o ecrã pede para a ligar
        linked: Boolean(person?.memberId || person?.userId),
        period,
        from: slot.from,
        to: slot.to,
        seconds: slot.seconds,
        entries: slot.entries,
        amount,
        withholdingPct,
        netAmount: round(amount * (1 - (withholdingPct ?? 0) / 100)),
        currency: person ? (currencyOf.get(person.connectionId) ?? null) : null,
      };
    })
    .sort((a, b) => a.from.localeCompare(b.from) || a.personName.localeCompare(b.personName));

  return { receivables, payables };
}
