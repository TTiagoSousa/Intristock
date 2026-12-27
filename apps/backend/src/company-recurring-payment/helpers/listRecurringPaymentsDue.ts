import { recurringPeriodDate, RecurringSchedule } from './recurringPeriodDate';

const iso = (date: Date) => date.toISOString().slice(0, 10);

export interface DueRecurring extends RecurringSchedule {
  id: string;
  status: string;
}

/**
 * Os períodos por registar dos pagamentos recorrentes ativos entre `firstMonth` e `until`:
 * cada mês deles (`recurringPeriodDate`) menos os já pagos (`paid`, `id|YYYY-MM`, só os
 * concluídos). Um período com um rascunho ou um cancelado continua por pagar e leva o id dele
 * (`drafts`), porque a base só deixa um pagamento por período. Os pausados e os acabados não
 * entram. Do mais antigo ao mais recente; em atraso se o dia já passou.
 */
export function listRecurringPaymentsDue<T extends DueRecurring>(
  recurrings: T[],
  paid: Set<string>,
  drafts: Map<string, string>,
  firstMonth: Date,
  until: Date,
  today: Date,
) {
  const due: {
    recurring: T;
    period: string;
    date: string;
    overdue: boolean;
    draftPaymentId: string | null;
  }[] = [];

  for (const recurring of recurrings) {
    if (recurring.status !== 'active') continue;
    for (
      let cursor = new Date(
        Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth(), 1),
      );
      cursor <= until;
      cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    ) {
      const period = cursor.toISOString().slice(0, 7);
      const date = recurringPeriodDate(recurring, period);
      if (!date || date > until || date < firstMonth) continue;
      const key = `${recurring.id}|${period}`;
      if (paid.has(key)) continue;
      due.push({
        recurring,
        period,
        date: iso(date),
        overdue: date < today,
        draftPaymentId: drafts.get(key) ?? null,
      });
    }
  }

  return due.sort((a, b) => a.date.localeCompare(b.date));
}
