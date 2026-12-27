import {
  DueRecurring,
  listRecurringPaymentsDue,
} from './listRecurringPaymentsDue';

export interface PlannedRecurring extends DueRecurring {
  paymentType: string;
  amount: number;
  supplierId: string | null;
  supplierGroupId: string | null;
  currencyRate: number | null;
  currencyId: string;
}

/**
 * A previsão dos pagamentos recorrentes por mês (`YYYY-MM` → valor e quantos), na moeda da
 * empresa: só os a pagar (`pay`), os períodos ainda sem pagamento concluído — e, com
 * `includeDrafts`, sem rascunho, porque o gráfico já o conta nos pagos —, com os filtros de
 * fornecedor ou grupo. Noutra moeda passa pela cotação da tabela (unidades por dólar).
 */
export function planRecurringByMonth(
  recurrings: PlannedRecurring[],
  paid: Set<string>,
  drafts: Map<string, string>,
  from: Date,
  until: Date,
  today: Date,
  options: {
    companyCurrencyId: string;
    companyRate: number | null;
    includeDrafts?: boolean;
    supplierId?: string;
    supplierGroupId?: string;
  },
) {
  const taken = options.includeDrafts
    ? new Set([...paid, ...drafts.keys()])
    : paid;
  const candidates = recurrings.filter(
    (recurring) =>
      recurring.paymentType === 'pay' &&
      (!options.supplierId || recurring.supplierId === options.supplierId) &&
      (!options.supplierGroupId ||
        recurring.supplierGroupId === options.supplierGroupId),
  );

  const months = new Map<string, { amount: number; count: number }>();
  for (const due of listRecurringPaymentsDue(
    candidates,
    taken,
    new Map(),
    from,
    until,
    today,
  )) {
    const { recurring } = due;
    const rate =
      recurring.currencyId !== options.companyCurrencyId &&
      recurring.currencyRate &&
      options.companyRate
        ? options.companyRate / recurring.currencyRate
        : 1;
    const month = due.date.slice(0, 7);
    const entry = months.get(month) ?? { amount: 0, count: 0 };
    entry.amount += recurring.amount * rate;
    entry.count++;
    months.set(month, entry);
  }
  return months;
}
