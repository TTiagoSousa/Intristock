const round = (value: number) => Math.round(value * 100) / 100;

export interface BudgetScopeInput {
  paymentType: string;
  periodStart: Date;
  periodEnd: Date;
  scope: string;
  supplierId: string | null;
  supplierGroupId: string | null;
  softwareId: string | null;
}

export interface BudgetPayment {
  amount: number;
  exchangeRate: number;
  paymentDate: Date;
  paymentType: string;
  status: string;
  supplierId: string | null;
  supplierGroupId: string | null;
  softwareId: string | null;
}

/**
 * O gasto (ou o recebido) real de um orçamento: os pagamentos concluídos do tipo dele com a
 * data dentro do período (inclusive) e do âmbito — tudo, um fornecedor, um grupo de
 * fornecedores ou um software —, cada um `amount × exchangeRate` (na moeda da empresa).
 */
export function computeBudgetActual(
  budget: BudgetScopeInput,
  payments: BudgetPayment[],
) {
  let actual = 0;
  let count = 0;
  for (const payment of payments) {
    if (
      payment.status !== 'completed' ||
      payment.paymentType !== budget.paymentType
    )
      continue;
    if (
      payment.paymentDate < budget.periodStart ||
      payment.paymentDate > budget.periodEnd
    )
      continue;
    if (budget.scope === 'supplier' && payment.supplierId !== budget.supplierId)
      continue;
    if (
      budget.scope === 'supplier_group' &&
      payment.supplierGroupId !== budget.supplierGroupId
    )
      continue;
    if (budget.scope === 'software' && payment.softwareId !== budget.softwareId)
      continue;
    actual += payment.amount * payment.exchangeRate;
    count++;
  }
  return { actual: round(actual), count };
}
