import { Prisma } from 'src/generated/prisma/client/client';
import { recurringPeriodDate } from './recurringPeriodDate';

const MAX_LOOKAHEAD_MONTHS = 48;

/**
 * Um pagamento recorrente como o ecrã o lê: o valor em número, o próximo período por pagar
 * (`nextPeriod`, `nextDate`: o primeiro desde o início que não tem um pagamento concluído, até
 * 4 anos à frente) e o último pago.
 */
export function presentRecurringPayment<
  T extends {
    id: string;
    amount: Prisma.Decimal | number;
    intervalMonths: number;
    dayOfMonth: number;
    startDate: Date;
    endDate: Date | null;
    status: string;
  },
>(
  row: T,
  payments: {
    recurringPeriod: string | null;
    status: string;
    paymentDate: Date;
  }[],
  today: Date,
) {
  const paid = payments.filter(
    (payment) => payment.status === 'completed' && payment.recurringPeriod,
  );
  const paidPeriods = new Set(paid.map((payment) => payment.recurringPeriod));
  const lastPaid =
    paid
      .map((payment) => payment.recurringPeriod!)
      .sort()
      .at(-1) ?? null;

  let nextPeriod: string | null = null;
  let nextDate: string | null = null;
  if (row.status === 'active') {
    const limit = new Date(
      Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth() + MAX_LOOKAHEAD_MONTHS,
        1,
      ),
    );
    for (
      let cursor = new Date(
        Date.UTC(
          row.startDate.getUTCFullYear(),
          row.startDate.getUTCMonth(),
          1,
        ),
      );
      cursor <= limit;
      cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    ) {
      const period = cursor.toISOString().slice(0, 7);
      const date = recurringPeriodDate(row, period);
      if (!date || paidPeriods.has(period)) continue;
      nextPeriod = period;
      nextDate = date.toISOString().slice(0, 10);
      break;
    }
  }

  return {
    ...row,
    amount: Number(row.amount),
    nextPeriod,
    nextDate,
    lastPaidPeriod: lastPaid,
    paidCount: paid.length,
  };
}
