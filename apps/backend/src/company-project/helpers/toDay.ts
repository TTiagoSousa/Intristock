/** Uma data sem hora (`@db.Date`) como "YYYY-MM-DD" (em UTC); nula fica nula. */
export function toDay(value: Date | null | undefined): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}
