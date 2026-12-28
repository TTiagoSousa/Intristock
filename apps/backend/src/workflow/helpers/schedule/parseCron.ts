export interface CronSpec {
  minutes: Set<number>;
  hours: Set<number>;
  days: Set<number>;
  months: Set<number>;
  /** 0 = domingo … 6 = sábado (o 7 do cron também é domingo). */
  weekdays: Set<number>;
  /** O dia do mês e o da semana com `*` (sem eles, basta um dos dois, como no cron). */
  anyDay: boolean;
  anyWeekday: boolean;
}

const NAMES: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

const numberOf = (text: string) => {
  const named = NAMES[text.toLowerCase()];
  if (named !== undefined) return named;
  return /^\d+$/.test(text) ? Number(text) : NaN;
};

/** Um campo do cron (`*`, `5`, `1-5`, `*\/15`, `1,15`, `mon-fri`) nos limites dados. */
function parseField(field: string, min: number, max: number) {
  const values = new Set<number>();
  for (const part of field.split(',')) {
    const [range, stepText] = part.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) return null;
    let from: number;
    let to: number;
    if (range === '*') {
      from = min;
      to = max;
    } else if (range.includes('-')) {
      const [a, b] = range.split('-');
      from = numberOf(a);
      to = numberOf(b);
    } else {
      from = numberOf(range);
      to = stepText === undefined ? from : max;
    }
    if (!Number.isInteger(from) || !Number.isInteger(to)) return null;
    if (from < min || to > max || from > to) return null;
    for (let value = from; value <= to; value += step) values.add(value);
  }
  return values.size ? values : null;
}

/**
 * Uma expressão cron de 5 campos (minuto, hora, dia do mês, mês, dia da semana), com
 * listas, intervalos, passos e os nomes em inglês dos meses e dos dias. Inválida: null.
 */
export function parseCron(expression: unknown): CronSpec | null {
  if (typeof expression !== 'string') return null;
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const minutes = parseField(fields[0], 0, 59);
  const hours = parseField(fields[1], 0, 23);
  const days = parseField(fields[2], 1, 31);
  const months = parseField(fields[3], 1, 12);
  const weekdays = parseField(fields[4], 0, 7);
  if (!minutes || !hours || !days || !months || !weekdays) return null;
  if (weekdays.has(7)) {
    weekdays.delete(7);
    weekdays.add(0);
  }
  return {
    minutes,
    hours,
    days,
    months,
    weekdays,
    anyDay: fields[2] === '*',
    anyWeekday: fields[4] === '*',
  };
}
