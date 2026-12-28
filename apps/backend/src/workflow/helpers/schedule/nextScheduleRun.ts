import { lisbonParts } from './lisbonParts';
import { lisbonToDate } from './lisbonToDate';
import { parseCron } from './parseCron';
import { parseTimes } from './parseTimes';

/** Até onde se procura a próxima volta (um cron de 29 de fevereiro pode esperar anos). */
const MAX_DAYS = 366 * 8;

/** Os dias a partir do de `after` (à hora de Lisboa): ano, mês, dia e o dia da semana. */
function* daysFrom(after: Date, count: number) {
  const start = lisbonParts(after);
  for (let offset = 0; offset < count; offset++) {
    const day = new Date(
      Date.UTC(start.year, start.month - 1, start.day + offset),
    );
    yield {
      year: day.getUTCFullYear(),
      month: day.getUTCMonth() + 1,
      day: day.getUTCDate(),
      // 0 = domingo, como o cron
      cronWeekday: day.getUTCDay(),
    };
  }
}

/**
 * A próxima volta de um horário depois de `after`, à hora de Lisboa. `weekly`: nos dias
 * da semana escolhidos (0 = segunda … 6 = domingo; nenhum = todos) às horas escolhidas;
 * `cron`: a expressão. Sem horas, com o cron inválido ou sem nenhuma volta: null.
 */
export function nextScheduleRun(
  config: Record<string, unknown>,
  after: Date,
): Date | null {
  if (config.mode === 'cron') {
    const spec = parseCron(config.cron);
    if (!spec) return null;
    const hours = [...spec.hours].sort((a, b) => a - b);
    const minutes = [...spec.minutes].sort((a, b) => a - b);
    for (const day of daysFrom(after, MAX_DAYS)) {
      if (!spec.months.has(day.month)) continue;
      const byDay = spec.days.has(day.day);
      const byWeekday = spec.weekdays.has(day.cronWeekday);
      const matches =
        spec.anyDay || spec.anyWeekday
          ? byDay && byWeekday
          : byDay || byWeekday;
      if (!matches) continue;
      for (const hour of hours)
        for (const minute of minutes) {
          const at = lisbonToDate(day.year, day.month, day.day, hour, minute);
          if (at.getTime() > after.getTime()) return at;
        }
    }
    return null;
  }

  const times = parseTimes(config.times);
  if (!times.length) return null;
  const days = Array.isArray(config.days)
    ? config.days.filter(
        (value): value is number =>
          Number.isInteger(value) && value >= 0 && value <= 6,
      )
    : [];
  for (const day of daysFrom(after, 9)) {
    const weekday = (day.cronWeekday + 6) % 7;
    if (days.length && !days.includes(weekday)) continue;
    for (const [hour, minute] of times) {
      const at = lisbonToDate(day.year, day.month, day.day, hour, minute);
      if (at.getTime() > after.getTime()) return at;
    }
  }
  return null;
}
