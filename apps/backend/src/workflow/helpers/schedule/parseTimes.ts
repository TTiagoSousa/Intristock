const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** As horas `HH:MM` de um campo `times`, por ordem e sem repetidas (as estragadas saem). */
export function parseTimes(raw: unknown): [number, number][] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  for (const value of raw) {
    const match = typeof value === 'string' ? TIME.exec(value.trim()) : null;
    if (match) seen.add(Number(match[1]) * 60 + Number(match[2]));
  }
  return [...seen]
    .sort((a, b) => a - b)
    .map((minutes) => [Math.floor(minutes / 60), minutes % 60]);
}
