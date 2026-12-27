import {
  CompanySoftwarePaymentRow,
  SoftwareLabelView,
} from '../repositories/software-repository';
import { SOFTWARE_STATUSES } from '../softwareOptions';
import { summarizeSoftwarePayments } from './summarizeSoftwarePayments';

export interface SoftwareForOverview {
  id: string;
  name: string;
  slug: string;
  kind: string;
  status: string;
  color: number;
  launchedAt: Date | null;
  labels: SoftwareLabelView[];
}

const UPCOMING_LIMIT = 6;

const round = (value: number) => Math.round(value * 100) / 100;

interface Money {
  costs: number;
  income: number;
}

const withNet = (money: Money) => ({
  costs: round(money.costs),
  income: round(money.income),
  net: round(money.income - money.costs),
});

/**
 * O painel do software da empresa, na moeda dela (`amount × exchangeRate`, só os pagamentos
 * concluídos): quantos há de cada estado, as contas de todos (totais, por mês e por categoria,
 * como na página de um), cada software pelo líquido (do melhor ao pior), os lançamentos que vêm
 * (a data a partir de hoje, sem os descontinuados) e cada etiqueta (quantos e as contas deles;
 * um software com duas etiquetas conta nas duas), mais os sem etiqueta, e as issues e os PRs
 * abertos no GitHub de cada um (por estado do IntriStock; só os que têm algum).
 */
export function summarizeSoftwareOverview(
  software: SoftwareForOverview[],
  payments: CompanySoftwarePaymentRow[],
  labels: SoftwareLabelView[],
  options: { months: number; today: Date },
  openIssues: { softwareId: string; kind: string; status: string }[] = [],
) {
  const money = new Map<string, Money & { count: number }>(
    software.map((item) => [item.id, { costs: 0, income: 0, count: 0 }]),
  );
  for (const payment of payments) {
    if (payment.status !== 'completed') continue;
    if (payment.paymentType !== 'pay' && payment.paymentType !== 'receive')
      continue;
    const row = money.get(payment.softwareId);
    if (!row) continue;
    const value = payment.amount * payment.exchangeRate;
    if (payment.paymentType === 'pay') row.costs += value;
    else row.income += value;
    row.count++;
  }

  const byStatus = Object.fromEntries(
    SOFTWARE_STATUSES.map((status) => [status, 0]),
  ) as Record<string, number>;
  for (const item of software)
    byStatus[item.status] = (byStatus[item.status] ?? 0) + 1;

  const brief = (item: SoftwareForOverview) => ({
    id: item.id,
    name: item.name,
    slug: item.slug,
    kind: item.kind,
    status: item.status,
    color: item.color,
  });

  const ranking = software
    .map((item) => {
      const row = money.get(item.id)!;
      return { ...brief(item), ...withNet(row), count: row.count };
    })
    .sort((a, b) => b.net - a.net || a.name.localeCompare(b.name));

  const today = Date.UTC(
    options.today.getUTCFullYear(),
    options.today.getUTCMonth(),
    options.today.getUTCDate(),
  );
  const upcoming = software
    .filter(
      (item) =>
        item.launchedAt &&
        item.launchedAt.getTime() >= today &&
        item.status !== 'discontinued',
    )
    .sort((a, b) => a.launchedAt!.getTime() - b.launchedAt!.getTime())
    .slice(0, UPCOMING_LIMIT)
    .map((item) => ({
      ...brief(item),
      launchedAt: item.launchedAt!.toISOString().slice(0, 10),
      days: Math.round((item.launchedAt!.getTime() - today) / 86_400_000),
    }));

  const byLabel = new Map(
    labels.map((label) => [
      label.id,
      { ...label, count: 0, costs: 0, income: 0 },
    ]),
  );
  const unlabelled = { count: 0, costs: 0, income: 0 };
  for (const item of software) {
    const row = money.get(item.id)!;
    const targets = item.labels.length
      ? item.labels.map((label) => byLabel.get(label.id)).filter(Boolean)
      : [unlabelled];
    for (const target of targets) {
      target!.count++;
      target!.costs += row.costs;
      target!.income += row.income;
    }
  }

  const issueRows = new Map<
    string,
    {
      open: number;
      issues: number;
      pulls: number;
      byStatus: Record<string, number>;
    }
  >();
  for (const issue of openIssues) {
    const row = issueRows.get(issue.softwareId) ?? {
      open: 0,
      issues: 0,
      pulls: 0,
      byStatus: {},
    };
    row.open++;
    if (issue.kind === 'pull') row.pulls++;
    else row.issues++;
    row.byStatus[issue.status] = (row.byStatus[issue.status] ?? 0) + 1;
    issueRows.set(issue.softwareId, row);
  }
  const issues = software
    .filter((item) => issueRows.has(item.id))
    .map((item) => ({ ...brief(item), ...issueRows.get(item.id)! }))
    .sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));

  const summary = summarizeSoftwarePayments(payments, options);
  return {
    counts: { total: software.length, byStatus },
    ...summary,
    ranking,
    upcoming,
    labels: [...byLabel.values()]
      .map((row) => ({ ...row, ...withNet(row) }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    unlabelled: { count: unlabelled.count, ...withNet(unlabelled) },
    issues,
  };
}
