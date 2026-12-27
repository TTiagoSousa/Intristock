/**
 * Dos pagamentos ligados aos períodos: os pagos (`id|período`, só os concluídos) e os que
 * ocupam o período sem o pagar (um rascunho ou um cancelado → o id dele).
 */
export function recurringPaymentMaps(
  payments: {
    id: string;
    recurringId: string | null;
    recurringPeriod: string | null;
    status: string;
  }[],
) {
  const paid = new Set<string>();
  const drafts = new Map<string, string>();
  for (const payment of payments) {
    if (!payment.recurringId || !payment.recurringPeriod) continue;
    const key = `${payment.recurringId}|${payment.recurringPeriod}`;
    if (payment.status === 'completed') paid.add(key);
    else drafts.set(key, payment.id);
  }
  return { paid, drafts };
}
