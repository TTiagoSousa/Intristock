import { SOFTWARE_PAYMENT_CATEGORIES } from '../softwareOptions';

export interface SoftwarePaymentForTotals {
  paymentType: string;
  status: string;
  amount: number;
  exchangeRate: number;
  paymentDate: Date;
  softwareCategory: string | null;
  // Uma linha que já junta vários (a soma feita na base): quantos são (por omissão 1)
  count?: number;
}

const round = (value: number) => Math.round(value * 100) / 100;

const monthOf = (date: Date) => date.toISOString().slice(0, 7);

/** Os `count` meses (YYYY-MM) que acabam no de `today`, do mais antigo ao mais recente. */
function monthsUntil(today: Date, count: number): string[] {
  const months: string[] = [];
  for (let back = count - 1; back >= 0; back--) {
    months.push(
      monthOf(
        new Date(
          Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 1),
        ),
      ),
    );
  }
  return months;
}

/**
 * As contas de um software na moeda da empresa (`amount × exchangeRate`), só com os pagamentos
 * concluídos: os custos (pagamentos), as receitas (recebimentos) e o líquido, por categoria (as da
 * lista, mais `none` para os sem categoria) e por mês (os últimos `months`, os vazios a 0; os de
 * antes contam nos totais). As transferências internas não contam. Uma linha pode já ser a
 * soma de vários (`count`, as somas da base por tipo, categoria e mês).
 */
export function summarizeSoftwarePayments(
  payments: SoftwarePaymentForTotals[],
  options: { months: number; today: Date },
) {
  const months = monthsUntil(options.today, options.months);
  const byMonth = new Map(
    months.map((month) => [month, { month, costs: 0, income: 0 }]),
  );
  const byCategory = new Map<
    string,
    { category: string; costs: number; income: number; count: number }
  >();
  let costs = 0;
  let income = 0;
  let count = 0;

  for (const payment of payments) {
    if (payment.status !== 'completed') continue;
    if (payment.paymentType !== 'pay' && payment.paymentType !== 'receive')
      continue;
    const value = payment.amount * payment.exchangeRate;
    const isCost = payment.paymentType === 'pay';
    const n = payment.count ?? 1;
    count += n;
    if (isCost) costs += value;
    else income += value;

    const known = (SOFTWARE_PAYMENT_CATEGORIES as readonly string[]).includes(
      payment.softwareCategory ?? '',
    );
    const category = known ? payment.softwareCategory! : 'none';
    const row = byCategory.get(category) ?? {
      category,
      costs: 0,
      income: 0,
      count: 0,
    };
    if (isCost) row.costs += value;
    else row.income += value;
    row.count += n;
    byCategory.set(category, row);

    const month = byMonth.get(monthOf(payment.paymentDate));
    if (month) {
      if (isCost) month.costs += value;
      else month.income += value;
    }
  }

  return {
    totals: {
      costs: round(costs),
      income: round(income),
      net: round(income - costs),
      count,
    },
    byCategory: [...byCategory.values()]
      .map((row) => ({
        ...row,
        costs: round(row.costs),
        income: round(row.income),
        net: round(row.income - row.costs),
      }))
      .sort((a, b) => b.costs + b.income - (a.costs + a.income)),
    byMonth: [...byMonth.values()].map((row) => ({
      ...row,
      costs: round(row.costs),
      income: round(row.income),
      net: round(row.income - row.costs),
    })),
  };
}
