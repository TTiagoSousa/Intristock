// O que se vê na página de uma simulação. Os quatro primeiros são os
// separadores do formulário (Settings); o 'result' é o separador do simulador.
// Na página, o resultado é o Resumo (a Visão geral e o Relatório completo, 'report'), o Diário dos trades ('journal'),
// os Horários ('hours' e as Sessões e gaps, 'sessions'), o Gráfico (velas com as entradas e saídas) e o Teste ao vivo ('live')
export type Run_Tab =
  | 'general'
  | 'indicators'
  | 'strategy'
  | 'rules'
  | 'result'
  | 'summary'
  | 'report'
  | 'journal'
  | 'hours'
  | 'sessions'
  | 'chart'
  | 'live';

export const SETTINGS_TABS: Run_Tab[] = ['general', 'indicators', 'strategy', 'rules'];

// Na página de uma simulação o separador vai no endereço (?view=), para a barra
// lateral o mostrar e mudar; sem ele, o Resumo
export const RUN_VIEW_PARAM = 'view';
// O Gráfico abre já num trade (vindo da página Trades): ?view=chart&trade=N
export const CHART_TRADE_PARAM = 'trade';
export const RUN_VIEWS: Run_Tab[] = [...SETTINGS_TABS, 'summary', 'report', 'journal', 'hours', 'sessions', 'chart', 'live'];

// O separador de cima do Diário (?view=journal&tab=…); sem ele, a Lista
export const JOURNAL_TAB_PARAM = 'tab';
export const JOURNAL_TABS = ['list', 'replay', 'extremes'] as const;
export type Journal_Tab = (typeof JOURNAL_TABS)[number];

export const journalTabOf = (search: string): Journal_Tab => {
  const tab = new URLSearchParams(search).get(JOURNAL_TAB_PARAM) as Journal_Tab | null;
  return tab && JOURNAL_TABS.includes(tab) ? tab : 'list';
};

// O separador de cima dos Horários (?view=hours&tab=…, o mesmo parâmetro); sem ele, a Hora × dia
export const HOURS_TABS = [
  'grid',
  'entry',
  'exit',
  'weekday',
  'seasonality',
  'night',
  'byEntry',
  'macro',
  'filters',
] as const;
export type Hours_Tab = (typeof HOURS_TABS)[number];

export const hoursTabOf = (search: string): Hours_Tab => {
  const tab = new URLSearchParams(search).get(JOURNAL_TAB_PARAM) as Hours_Tab | null;
  return tab && HOURS_TABS.includes(tab) ? tab : 'grid';
};

// O separador de cima das Sessões e gaps (?view=sessions&tab=…); sem ele, as Sessões mundiais
export const SESSIONS_TABS = ['world', 'moments', 'work', 'weekend', 'liquidity'] as const;
export type Sessions_Tab = (typeof SESSIONS_TABS)[number];

export const sessionsTabOf = (search: string): Sessions_Tab => {
  const tab = new URLSearchParams(search).get(JOURNAL_TAB_PARAM) as Sessions_Tab | null;
  return tab && SESSIONS_TABS.includes(tab) ? tab : 'world';
};

export const runViewOf =(search: string): Run_Tab => {
  const view = new URLSearchParams(search).get(RUN_VIEW_PARAM) as Run_Tab | null;
  return view && RUN_VIEWS.includes(view) ? view : 'summary';
};
