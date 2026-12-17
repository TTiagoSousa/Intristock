import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaTimeTrackingRepository } from '../repositories/prisma/prisma-time-tracking-repository';
import { TimeTrackingSummaryQueryDto } from '../dto/time-tracking.dto';
import { assertTimesheetAccess } from './assertTimesheetAccess';
import { entryValue } from './entryValue';
import { localDay, resolveTimezone } from './localDay';

const round = (value: number) => Math.round(value * 100) / 100;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Os meses de `first` a `last` (YYYY-MM), inclusive. */
const monthsBetween = (first: string, last: string) => {
  const list: string[] = [];
  const cursor = new Date(`${first}-01T00:00:00Z`);
  while (cursor.toISOString().slice(0, 7) <= last) {
    list.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return list;
};

/**
 * A visão geral do banco de horas: os cartões (horas e valor deste mês e do anterior, o
 * recebido no período e o que falta receber de sempre), o valor de cada mês por cliente
 * (pago e por pagar), as somas por cliente no período, os últimos pagamentos e os packs de horas
 * (`packs`: por cliente que já pagou horas adiantadas, as compradas, as gastas e as que faltam — ou,
 * gastas todas, as que já passaram e estão por pagar).
 */
export async function summarizeTimeTracking(
  userId: string,
  companyId: string,
  query: TimeTrackingSummaryQueryDto,
  repository: PrismaTimeTrackingRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertTimesheetAccess(userId, companyId, companyRepository, false);
  const timeZone = resolveTimezone(query.tz);
  const months = query.months ?? 12;
  const now = new Date();
  const currentMonth = localDay(now, timeZone).slice(0, 7);
  const firstDate = new Date(`${currentMonth}-01T00:00:00Z`);
  firstDate.setUTCMonth(firstDate.getUTCMonth() - (months - 1));
  const firstMonth = firstDate.toISOString().slice(0, 7);
  const previousDate = new Date(`${currentMonth}-01T00:00:00Z`);
  previousDate.setUTCMonth(previousDate.getUTCMonth() - 1);
  const previousMonth = previousDate.toISOString().slice(0, 7);

  // Os registos que os meses do gráfico e os cartões deste mês e do anterior podem ver: um dia
  // antes do primeiro (os meses são no fuso pedido, que fica a menos de um dia de UTC)
  const windowStart = new Date(Math.min(firstDate.getTime(), previousDate.getTime()) - DAY_MS);
  const [connections, recent, olderUnpaid, settlements, allSettlements] = await Promise.all([
    repository.findConnections(companyId),
    repository.findEntries({ companyId, from: windowStart }),
    // O por receber é de sempre: dos de antes, só os que ainda têm horas por pagar
    repository.findUnpaidEntries({ companyId, to: windowStart }),
    repository.findSettlements(companyId, new Date(firstDate.getTime() - DAY_MS)),
    // Os packs são de sempre: um pago há um ano ainda pode ter horas por gastar
    repository.findSettlementsList(companyId, {}),
  ]);
  // Do mais recente, como antes (os de antes da janela não caem em nenhum mês nem cartão do mês)
  const entries = [...recent, ...olderUnpaid];

  const monthly = new Map(
    monthsBetween(firstMonth, currentMonth).map((month) => [
      month,
      { month, seconds: 0, amount: 0, paid: 0, unpaid: 0, byClient: {} as Record<string, number> },
    ]),
  );
  const byClient = new Map<string, { id: string | null; name: string | null; seconds: number; amount: number; unpaid: number }>();
  const cards = {
    secondsThisMonth: 0,
    secondsPreviousMonth: 0,
    amountThisMonth: 0,
    amountPreviousMonth: 0,
    amountPeriod: 0,
    received: 0,
    receivedGross: 0,
    receivedThisMonth: 0,
    pending: 0,
    pendingSeconds: 0,
    pendingClients: 0,
  };
  const pendingClients = new Set<string>();
  // O que cada cliente tem por pagar (de sempre): num cliente de packs, as horas que já passaram do pack
  const unpaidByClient = new Map<string, { seconds: number; amount: number }>();

  for (const entry of entries) {
    const value = entryValue(entry);
    const month = localDay(entry.start, timeZone).slice(0, 7);
    if (value.unpaidAmount > 0) {
      cards.pending += value.unpaidAmount;
      cards.pendingSeconds += value.unpaidSeconds;
      pendingClients.add(entry.clientId ?? 'none');
      if (entry.clientId) {
        const open = unpaidByClient.get(entry.clientId) ?? { seconds: 0, amount: 0 };
        open.seconds += value.unpaidSeconds;
        open.amount += value.unpaidAmount;
        unpaidByClient.set(entry.clientId, open);
      }
    }
    if (month === currentMonth) {
      cards.secondsThisMonth += value.seconds;
      cards.amountThisMonth += value.amount;
    } else if (month === previousMonth) {
      cards.secondsPreviousMonth += value.seconds;
      cards.amountPreviousMonth += value.amount;
    }
    const slot = monthly.get(month);
    if (!slot) continue;
    cards.amountPeriod += value.amount;
    slot.seconds += value.seconds;
    slot.amount += value.amount;
    slot.paid += value.paidAmount;
    slot.unpaid += value.unpaidAmount;
    const key = entry.clientId ?? 'none';
    slot.byClient[key] = (slot.byClient[key] ?? 0) + value.amount;
    const client = byClient.get(key) ?? {
      id: entry.client?.id ?? null,
      name: entry.client?.name ?? null,
      seconds: 0,
      amount: 0,
      unpaid: 0,
    };
    client.seconds += value.seconds;
    client.amount += value.amount;
    client.unpaid += value.unpaidAmount;
    byClient.set(key, client);
  }
  cards.pendingClients = pendingClients.size;

  for (const settlement of settlements) {
    const paidMonth = settlement.paidAt.toISOString().slice(0, 7);
    if (paidMonth < firstMonth) continue;
    cards.received += Number(settlement.netAmount);
    cards.receivedGross += Number(settlement.grossAmount);
    if (paidMonth === currentMonth) cards.receivedThisMonth += Number(settlement.netAmount);
  }

  // Os packs: as liquidações por horas (`mode` hours), por cliente. Da mais recente para trás.
  const packs = new Map<
    string,
    {
      clientId: string;
      name: string;
      count: number;
      boughtSeconds: number;
      boughtAmount: number;
      usedSeconds: number;
      // Cada pack, do mais recente: o dia, as horas compradas, as gastas e o valor
      items: { id: string; paidAt: string; seconds: number; usedSeconds: number; grossAmount: number }[];
      last: { paidAt: string; seconds: number; grossAmount: number; hourlyRate: number };
    }
  >();
  for (const settlement of allSettlements) {
    if (settlement.mode !== 'hours') continue;
    const used = Math.min(
      settlement.allocations.reduce((sum, allocation) => sum + allocation.seconds, 0),
      settlement.seconds,
    );
    const pack = packs.get(settlement.clientId) ?? {
      clientId: settlement.clientId,
      name: settlement.client.name,
      count: 0,
      boughtSeconds: 0,
      boughtAmount: 0,
      usedSeconds: 0,
      items: [],
      // Vêm do mais recente: o primeiro é o último pack
      last: {
        paidAt: settlement.paidAt.toISOString().slice(0, 10),
        seconds: settlement.seconds,
        grossAmount: Number(settlement.grossAmount),
        hourlyRate: Number(settlement.hourlyRate),
      },
    };
    pack.count += 1;
    pack.boughtSeconds += settlement.seconds;
    pack.boughtAmount += Number(settlement.grossAmount);
    pack.usedSeconds += used;
    pack.items.push({
      id: settlement.id,
      paidAt: settlement.paidAt.toISOString().slice(0, 10),
      seconds: settlement.seconds,
      usedSeconds: used,
      grossAmount: Number(settlement.grossAmount),
    });
    packs.set(settlement.clientId, pack);
  }
  const packList = [...packs.values()]
    .map((pack) => {
      const leftSeconds = pack.boughtSeconds - pack.usedSeconds;
      const over = leftSeconds > 0 ? { seconds: 0, amount: 0 } : (unpaidByClient.get(pack.clientId) ?? { seconds: 0, amount: 0 });
      return {
        ...pack,
        boughtAmount: round(pack.boughtAmount),
        leftSeconds,
        overSeconds: over.seconds,
        overAmount: round(over.amount),
      };
    })
    // Primeiro os que já passaram (mais horas por pagar primeiro), depois os que estão a acabar
    .sort((a, b) => b.overSeconds - a.overSeconds || a.leftSeconds - b.leftSeconds || a.name.localeCompare(b.name));

  const roundCards = Object.fromEntries(
    Object.entries(cards).map(([key, value]) => [key, key.toLowerCase().includes('seconds') || key === 'pendingClients' ? value : round(value)]),
  ) as typeof cards;

  return {
    currency: connections[0]?.currency ?? null,
    connections: connections.length,
    months: [...monthly.values()].map((slot) => ({
      ...slot,
      amount: round(slot.amount),
      paid: round(slot.paid),
      unpaid: round(slot.unpaid),
      byClient: Object.fromEntries(Object.entries(slot.byClient).map(([key, value]) => [key, round(value)])),
    })),
    cards: roundCards,
    byClient: [...byClient.entries()]
      .map(([key, client]) => ({ key, ...client, amount: round(client.amount), unpaid: round(client.unpaid) }))
      .sort((a, b) => b.amount - a.amount || b.seconds - a.seconds),
    packs: packList,
    settlements: settlements.slice(0, 8).map((settlement) => ({
      id: settlement.id,
      client: settlement.client,
      paidAt: settlement.paidAt.toISOString().slice(0, 10),
      seconds: settlement.seconds,
      grossAmount: Number(settlement.grossAmount),
      netAmount: Number(settlement.netAmount),
      recorded: Boolean(settlement.companyPaymentId),
    })),
  };
}
