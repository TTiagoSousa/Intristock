import { invoiceDaysOverdue } from './invoiceDaysOverdue';

const round = (value: number) => Math.round(value * 100) / 100;

export interface AgeingInvoice {
  direction: string;
  status: string;
  dueDate: Date | null;
  totalAmount: number;
  paidAmount: number;
  currencyId: string;
}

const emptyBuckets = () => ({
  notDue: 0,
  days0to30: 0,
  days31to60: 0,
  days61to90: 0,
  days90plus: 0,
  overdue: 0,
  total: 0,
  count: 0,
  overdueCount: 0,
});

export type AgeingBuckets = ReturnType<typeof emptyBuckets>;

/**
 * A antiguidade do que está por pagar e por receber: o que falta de cada fatura emitida ou paga
 * em parte (total − pago), passado à moeda da empresa por `toCompany`, por dias de atraso —
 * ainda não venceu, 0–30, 31–60, 61–90 e mais de 90 — e os totais.
 */
export function ageInvoices(
  invoices: AgeingInvoice[],
  today: Date,
  toCompany: (amount: number, currencyId: string) => number,
) {
  const result = { payable: emptyBuckets(), receivable: emptyBuckets() };

  for (const invoice of invoices) {
    if (invoice.status !== 'open' && invoice.status !== 'partial') continue;
    const buckets =
      invoice.direction === 'receivable' ? result.receivable : result.payable;
    const outstanding = toCompany(
      Math.max(0, invoice.totalAmount - invoice.paidAmount),
      invoice.currencyId,
    );
    const days = invoiceDaysOverdue(invoice, today);

    buckets.total += outstanding;
    buckets.count++;
    if (days === 0) {
      buckets.notDue += outstanding;
      continue;
    }
    buckets.overdue += outstanding;
    buckets.overdueCount++;
    if (days <= 30) buckets.days0to30 += outstanding;
    else if (days <= 60) buckets.days31to60 += outstanding;
    else if (days <= 90) buckets.days61to90 += outstanding;
    else buckets.days90plus += outstanding;
  }

  for (const buckets of [result.payable, result.receivable]) {
    for (const key of Object.keys(buckets) as (keyof AgeingBuckets)[]) {
      if (key !== 'count' && key !== 'overdueCount')
        buckets[key] = round(buckets[key]);
    }
  }
  return result;
}
