import { DEFAULT_TIMEZONE, localDay } from 'src/time-tracking/helpers/localDay';

export type EarnedShare = { month: string; share: number };

const PERIOD_MONTH = /^(\d{4}-\d{2})/;

/**
 * O mês (ou os meses) em que se ganhou cada ganho, para o gráfico dos ganhos por mês, que conta
 * o trabalho e não o dia em que se recebeu: um ganho de um pagamento das horas reparte-se pelos
 * meses das horas que pagou (pelos segundos, no fuso das horas); um com `period` (um salário, o
 * de uma fonte) vai para o mês dele; os outros, para o mês da data.
 */
export function earnedMonths(
  incomes: { id: string; date: string; period: string | null }[],
  payouts: {
    personalIncomeId: string | null;
    allocations: { seconds: number; entry: { start: Date } }[];
  }[],
): Map<string, EarnedShare[]> {
  const byIncome = new Map<string, Map<string, number>>();
  for (const payout of payouts) {
    if (!payout.personalIncomeId) continue;
    const months = byIncome.get(payout.personalIncomeId) ?? new Map<string, number>();
    for (const allocation of payout.allocations) {
      if (allocation.seconds <= 0) continue;
      const month = localDay(allocation.entry.start, DEFAULT_TIMEZONE).slice(0, 7);
      months.set(month, (months.get(month) ?? 0) + allocation.seconds);
    }
    byIncome.set(payout.personalIncomeId, months);
  }

  const result = new Map<string, EarnedShare[]>();
  for (const income of incomes) {
    const months = byIncome.get(income.id);
    const total = months ? [...months.values()].reduce((sum, seconds) => sum + seconds, 0) : 0;
    if (months && total > 0) {
      result.set(
        income.id,
        [...months.entries()].map(([month, seconds]) => ({ month, share: seconds / total })),
      );
      continue;
    }
    const month = income.period?.match(PERIOD_MONTH)?.[1] ?? income.date.slice(0, 7);
    result.set(income.id, [{ month, share: 1 }]);
  }
  return result;
}
