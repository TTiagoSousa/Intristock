import type { Software_Status } from '../../../../Hooks/Companies/useSoftware';

// O tom da pílula de cada estado (as classes do `.Pill`)
export const STATUS_TONE: Record<Software_Status, string> = {
  idea: 'Gold',
  development: 'Info',
  beta: 'Warn',
  live: 'Ok',
  discontinued: 'Bad',
};

// Os períodos do gráfico custos vs receitas, em meses para trás
export const SOFTWARE_CHART_MONTHS = [6, 12, 24] as const;
