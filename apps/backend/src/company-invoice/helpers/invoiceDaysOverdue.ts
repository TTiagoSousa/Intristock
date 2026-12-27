const DAY_MS = 86_400_000;

/**
 * Quantos dias passaram do vencimento (0 se ainda não venceu, não tem data ou já não está por
 * pagar). Só uma emitida ou paga em parte pode estar em atraso.
 */
export function invoiceDaysOverdue(
  invoice: { status: string; dueDate: Date | null },
  today: Date,
) {
  if (
    !invoice.dueDate ||
    (invoice.status !== 'open' && invoice.status !== 'partial')
  )
    return 0;
  const days = Math.floor(
    (today.getTime() - invoice.dueDate.getTime()) / DAY_MS,
  );
  return days > 0 ? days : 0;
}
