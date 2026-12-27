const round = (value: number) => Math.round(value * 100) / 100;

/** O nome para comparar: sem acentos, maiúsculas, pontuação nem espaços ("S.A." = "SA"). */
export const groupNameKey = (name: string | null | undefined) =>
  (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

export interface GroupCompany {
  id: string;
  name: string;
}

export interface GroupPayment {
  companyId: string;
  /** 'YYYY-MM-DD' */
  day: string;
  paymentType: string;
  /** Na moeda da empresa do pagamento (`amount × exchangeRate`) */
  value: number;
  /** O nome do fornecedor (a contraparte) e o da plataforma dele, se vier do catálogo */
  supplierName?: string | null;
  platformName?: string | null;
}

export interface GroupMonth {
  month: string;
  receive: number;
  pay: number;
  net: number;
}

const emptyMonths = (months: string[]) =>
  new Map(months.map((month) => [month, { receive: 0, pay: 0 }]));

const toRows = (
  map: Map<string, { receive: number; pay: number }>,
): GroupMonth[] =>
  [...map].map(([month, { receive, pay }]) => ({
    month,
    receive: round(receive),
    pay: round(pay),
    net: round(receive - pay),
  }));

const sum = (rows: GroupMonth[]) => {
  const receive = rows.reduce((total, row) => total + row.receive, 0);
  const pay = rows.reduce((total, row) => total + row.pay, 0);
  return {
    receive: round(receive),
    pay: round(pay),
    net: round(receive - pay),
  };
};

/**
 * As contas do grupo: cada empresa mês a mês e o total, tudo na moeda da mãe (`convert` passa
 * o valor da moeda da empresa para a da mãe no dia do pagamento).
 *
 * Os pagamentos entre empresas do grupo não contam (no total eram dinheiro a sair de um bolso
 * para o outro): não há ligação na base entre um fornecedor e a empresa do grupo que ele é, por
 * isso reconhecem-se pelo nome — o do fornecedor ou o da plataforma dele igual ao de outra
 * empresa do grupo, sem contar acentos, maiúsculas nem pontuação. Ficam à parte, em `excluded`.
 */
export function consolidateGroup(
  companies: GroupCompany[],
  months: string[],
  payments: GroupPayment[],
  convert: (value: number, companyId: string, day: string) => number,
) {
  const nameOwners = new Map<string, Set<string>>();
  for (const company of companies) {
    const key = groupNameKey(company.name);
    if (!key) continue;
    const owners = nameOwners.get(key) ?? new Set<string>();
    owners.add(company.id);
    nameOwners.set(key, owners);
  }
  // Outra empresa do grupo com este nome (a própria não conta)
  const isGroupParty = (companyId: string, name?: string | null) => {
    const owners = nameOwners.get(groupNameKey(name));
    return !!owners && [...owners].some((id) => id !== companyId);
  };

  const perCompany = new Map(
    companies.map((company) => [
      company.id,
      {
        months: emptyMonths(months),
        excluded: { count: 0, receive: 0, pay: 0 },
      },
    ]),
  );

  for (const payment of payments) {
    const entry = perCompany.get(payment.companyId);
    if (!entry) continue;
    const month = entry.months.get(payment.day.slice(0, 7));
    if (!month) continue;
    if (payment.paymentType !== 'pay' && payment.paymentType !== 'receive')
      continue;
    const value = convert(payment.value, payment.companyId, payment.day);
    const side = payment.paymentType === 'pay' ? 'pay' : 'receive';
    if (
      isGroupParty(payment.companyId, payment.supplierName) ||
      isGroupParty(payment.companyId, payment.platformName)
    ) {
      entry.excluded.count++;
      entry.excluded[side] += value;
      continue;
    }
    month[side] += value;
  }

  const totals = emptyMonths(months);
  const rows = companies.map((company) => {
    const entry = perCompany.get(company.id)!;
    const companyMonths = toRows(entry.months);
    for (const row of companyMonths) {
      const total = totals.get(row.month)!;
      total.receive += row.receive;
      total.pay += row.pay;
    }
    return {
      id: company.id,
      months: companyMonths,
      totals: sum(companyMonths),
      excluded: {
        count: entry.excluded.count,
        receive: round(entry.excluded.receive),
        pay: round(entry.excluded.pay),
      },
    };
  });
  const totalMonths = toRows(totals);

  return {
    companies: rows,
    months: totalMonths,
    totals: sum(totalMonths),
  };
}
