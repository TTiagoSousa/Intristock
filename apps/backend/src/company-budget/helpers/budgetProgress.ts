const round = (value: number) => Math.round(value * 100) / 100;

// A partir de quanto o ecrã avisa
export const BUDGET_WARNING_PCT = 80;

/**
 * Como vai um orçamento: a % usada, o que sobra (negativo se passou) e o estado — `ok`,
 * `warning` (a partir de 80%) ou `over` (passou dos 100%).
 */
export function budgetProgress(amount: number, actual: number) {
  const usedPct = amount > 0 ? round((actual / amount) * 100) : 0;
  return {
    actual,
    usedPct,
    remaining: round(amount - actual),
    state:
      usedPct > 100 ? 'over' : usedPct >= BUDGET_WARNING_PCT ? 'warning' : 'ok',
  } as const;
}
