import { PrismaPersonalIncomeRepository } from '../repositories/prisma/prisma-personal-income-repository';
import { IncomesQueryDto } from '../dto/income-query.dto';
import { resolveOptionalPage } from 'src/common/page-query';

const toNumber = (value: unknown) => (value === null ? null : Number(value));

/**
 * Os ganhos registados da pessoa, do mais recente ao mais antigo, com os
 * números já em número e a empresa de onde veio (a da fonte, ou a que paga o
 * salário).
 */
export async function findIncomes(
  userId: string,
  query: IncomesQueryDto,
  repository: PrismaPersonalIncomeRepository,
) {
  return shape(await repository.findIncomes(userId, filtersOf(query)));
}

const filtersOf = (query: IncomesQueryDto) => ({
  from: query.from ? new Date(query.from) : undefined,
  to: query.to ? new Date(query.to) : undefined,
  kind: query.kind,
  sourceId: query.sourceId,
  status: query.status,
});

/** O `GET /personal-income/incomes`: a lista toda ou, com `page`, só essa página. */
export async function findIncomeRegister(
  userId: string,
  query: IncomesQueryDto,
  repository: PrismaPersonalIncomeRepository,
) {
  const filters = filtersOf(query);
  const page = resolveOptionalPage(query);
  const incomes = await repository.findIncomes(userId, filters, page ?? undefined);
  const items = shape(incomes);
  if (!page) return items;

  // Às páginas: a página, quantos há e os recebidos de todos somados por moeda e
  // dia (o ecrã converte-os pela cotação do dia, como a lista toda)
  const [total, received] = await Promise.all([
    repository.countIncomes(userId, filters),
    repository.sumReceivedByDay(userId, filters),
  ]);
  return {
    items,
    total,
    received: received.map((row) => ({
      currency: row.currency,
      date: row.date.toISOString().slice(0, 10),
      amount: row.amount,
    })),
  };
}

function shape(incomes: Awaited<ReturnType<PrismaPersonalIncomeRepository['findIncomes']>>) {
  return incomes.map(({ memberPay, ...income }) => ({
    ...income,
    date: income.date.toISOString().slice(0, 10),
    grossAmount: toNumber(income.grossAmount),
    amount: Number(income.amount),
    withholdingPct: toNumber(income.withholdingPct),
    company: memberPay?.member.company ?? null,
  }));
}
