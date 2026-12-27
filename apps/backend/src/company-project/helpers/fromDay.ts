/** "YYYY-MM-DD" → a meia-noite UTC desse dia (o que o `@db.Date` guarda); vazio → null. */
export function fromDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  return new Date(`${value}T00:00:00.000Z`);
}
