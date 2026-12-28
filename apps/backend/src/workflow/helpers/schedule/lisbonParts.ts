/** O fuso de todos os horários dos workflows. */
export const WORKFLOW_TIME_ZONE = 'Europe/Lisbon';

const FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: WORKFLOW_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  weekday: 'short',
  hourCycle: 'h23',
});

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface LisbonParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = segunda … 6 = domingo. */
  weekday: number;
}

/** Um instante à hora de Lisboa, partido. */
export function lisbonParts(date: Date): LisbonParts {
  const parts = Object.fromEntries(
    FORMAT.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: WEEKDAYS.indexOf(parts.weekday),
  };
}
