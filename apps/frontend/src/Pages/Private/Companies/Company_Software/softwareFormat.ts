import type { Github_Issue_Status, Software_Status } from '../../../../Hooks/Companies/useSoftware';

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

// O tom da coluna de cada estado de uma issue no quadro
export const ISSUE_STATUS_TONE: Record<Github_Issue_Status, string> = {
  backlog: '',
  todo: 'Info',
  in_progress: 'Warn',
  review: 'Gold',
  done: 'Ok',
  cancelled: '',
};
