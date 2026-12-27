export interface RecurringSchedule {
  intervalMonths: number;
  dayOfMonth: number;
  startDate: Date;
  endDate: Date | null;
}

const PERIOD = /^(\d{4})-(0[1-9]|1[0-2])$/;

/**
 * O dia em que um pagamento recorrente vence no período `YYYY-MM`, ou `null` se esse mês não é
 * dele: os meses são o do início e depois de `intervalMonths` em `intervalMonths`, no
 * `dayOfMonth` (o último dia nos meses curtos), entre o início e o fim (inclusive).
 */
export function recurringPeriodDate(
  schedule: RecurringSchedule,
  period: string,
): Date | null {
  const match = PERIOD.exec(period);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const offset =
    (year - schedule.startDate.getUTCFullYear()) * 12 +
    (month - schedule.startDate.getUTCMonth());
  const interval = Math.max(1, schedule.intervalMonths);
  if (offset < 0 || offset % interval !== 0) return null;

  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const date = new Date(
    Date.UTC(year, month, Math.min(schedule.dayOfMonth, daysInMonth)),
  );
  if (date < schedule.startDate) return null;
  if (schedule.endDate && date > schedule.endDate) return null;
  return date;
}
