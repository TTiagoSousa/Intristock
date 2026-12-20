import type { Instrument_Metadata, Instrument_Type } from './useMarketInstruments';
import type { Timeframe, Side, Fee_Mode, Simulation_Options_Payload, Indicator_Payload, Condition_Payload, Entry_Payload } from './simulationStrategy';

// Uma simulação (o pedido, o estado, o resultado e o progresso) e os trades dela

// `cancelling`: pediu-se para cancelar e o simulador ainda a está a parar (conta
// como a correr); `cancelled`: acabou sem resultado, como a que falhou
export type Run_Status = 'queued' | 'running' | 'cancelling' | 'done' | 'failed' | 'cancelled';

// Na fila, a correr ou a cancelar: ainda não acabou
export const isActiveStatus = (status: Run_Status) =>
  status === 'queued' || status === 'running' || status === 'cancelling';


export interface Simulation_Result {
  initialCapital: number;
  finalCapital: number;
  netProfit: number;
  netProfitPct: number;
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  profitFactor: number | null;
  maxDrawdownPct: number;
  avgTradePct: number | null;
  bestTradePct: number | null;
  worstTradePct: number | null;
  totalFees: number;
  // Faltam nas simulações anteriores ao slippage e aos depósitos
  totalSlippage?: number;
  totalDeposits?: number;
  // Faltam nas anteriores às posições múltiplas, aos futuros e às amostras
  totalFunding?: number;
  skippedOrders?: number;
  maxOpenPositions?: number;
  // Na moeda do ativo (BTC num BTC/USDT)
  inBase?: { initial: number; deposits: number; final: number; netProfitPct: number };
  samples?: {
    splitPct: number;
    splitTime: number;
    inSample: Sample_Result;
    outOfSample: Sample_Result;
  };
  // signal falta nas simulações anteriores às condições de saída
  exitReasons: { stop_loss: number; take_profit: number; signal?: number; end: number } & Record<string, number>;
  // Só nas simulações com várias entradas
  longs?: number;
  shorts?: number;
  byEntry?: { rule: number; side: Side; trades: number; wins: number; pnl: number }[];
  // Cada par entrada → saída (exit: stop_loss, take_profit, signal:N ou end)
  byExit?: { rule: number; exit: string; trades: number; wins: number; pnl: number }[];
  buyHoldPct: number;
  bars: number;
  firstBarTime: number;
  lastBarTime: number;
}

// O resumo de uma parte do período (dentro ou fora da amostra)
export interface Sample_Result {
  trades: number;
  wins: number;
  winRate: number | null;
  netProfit: number;
  netProfitPct: number | null;
  profitFactor: number | null;
  maxDrawdownPct: number;
  buyHoldPct: number;
}

// Uma mini-linha: os instantes (ms UTC) e os valores
export interface Overview_Series {
  t: number[];
  v: number[];
}

export interface Overview_Cards {
  finalCapital: number | null;
  initialCapital: number;
  deposits: number | null;
  netProfit: number | null;
  returnPct: number | null;
  cagrPct: number | null;
  buyHoldPct: number | null;
  sharpe: number | null;
  sortino: number | null;
  maxDrawdownPct: number | null;
  calmar: number | null;
  drawdownDays: number | null;
  volatilityPct: number | null;
  trades: number;
  tradesPerMonth: number | null;
  winRate: number | null;
  payoff: number | null;
  profitFactor: number | null;
  expectancy: number | null;
  costs: number | null;
  timeInMarketPct: number | null;
  maxOpenPositions: number;
  positiveDaysPct: number | null;
  days: number;
}

export type Overview_Key =
  | 'finalCapital'
  | 'returnPct'
  | 'buyHoldPct'
  | 'sharpe'
  | 'maxDrawdownPct'
  | 'volatilityPct'
  | 'trades'
  | 'winRate'
  | 'profitFactor'
  | 'costs'
  | 'timeInMarketPct'
  | 'positiveDaysPct';

// O «Estado atual»: onde está o robô na última vela (as horas em ms UTC)
export interface Overview_Current {
  endAt: number;
  drawdownPct: number | null;
  peakAt: number;
  daysSinceHigh: number | null;
  medianDrawdownDays: number | null;
  streak: number;
  streakKind: 'win' | 'loss' | null;
  worstLossStreak: number;
  bestWinStreak: number;
  // As posições que o motor fechou no fim (saída `end`), com o resultado em R nesse momento
  open: { entryRule: number; side: 'long' | 'short'; r: number | null; pnl: number | null }[];
  // O motivo do funil que o parou (`entered`, `ordersPlaced`, `blockedMaxPositions`…)
  lastSignal: { time: number; rule: number; outcome: string } | null;
  newHighs: number;
  daysPerHigh: number | null;
}

// Horários → Hora × dia: uma célula de um dia da semana e de uma hora (Lisboa); nula sem trades
export interface Hour_Map_Cell {
  n: number;
  // O P&L médio na cotada, a win rate e a % que saiu no stop (0–100)
  pnl: number;
  win: number;
  stops: number;
}

export interface Hour_Map_Grid {
  // cells[dia][hora], dia 0 = segunda
  cells: (Hour_Map_Cell | null)[][];
  // O total de cada dia: os trades somados, o resto a média das células com valor
  days: (Hour_Map_Cell | null)[];
}

export interface Run_Hour_Map {
  timezone: string;
  // Abaixo disto a célula aparece esbatida
  minTrades: number;
  entry: Hour_Map_Grid;
  exit: Hour_Map_Grid;
}

// Horários → Hora × dia: uma combinação dia da semana (0 = segunda) + hora, com 3 ou mais trades
export interface Hour_Ranking_Row {
  day: number;
  hour: number;
  n: number;
  // O P&L médio por trade e o total, na cotada
  avg: number;
  total: number;
}

export interface Hour_Ranking_Side {
  // Da melhor para baixo
  best: Hour_Ranking_Row[];
  // Da pior para cima (nenhuma das melhores)
  worst: Hour_Ranking_Row[];
  // Quantas combinações têm trades que cheguem
  combinations: number;
}

export interface Run_Hour_Ranking {
  timezone: string;
  minTrades: number;
  entry: Hour_Ranking_Side;
  exit: Hour_Ranking_Side;
}

// Horários → Hora de entrada: uma linha por hora (Lisboa) dos trades fechados, pela hora a que abriram
export type Hour_Entry_Session = 'asia' | 'europe' | 'overlap' | 'us' | 'night';
export interface Hour_Entry_Row {
  hour: number;
  session: Hour_Entry_Session;
  n: number;
  // Nulos numa hora sem trades
  pct: number | null;
  win: number | null;
  stops: number | null;
  pnl: number | null;
  expectancy: number | null;
  // A duração média em velas da simulação (nula se nenhum a tem)
  bars: number | null;
  // Os trades de cada entrada da estratégia (pela regra, "1", "2"…)
  byEntry: Record<string, number>;
  topEntry: number | null;
}

export interface Run_Hour_Entry {
  timezone: string;
  minTrades: number;
  total: number;
  // A win rate de todos os trades fechados (a média tracejada)
  win: number | null;
  sessions: { name: Hour_Entry_Session; from: number; to: number }[];
  // As entradas que abriram trades, com o nome da estratégia (vazio = «Entrada N»)
  entries: { rule: number; name: string }[];
  hours: Hour_Entry_Row[];
}

// As entradas que abriram trades, com o nome da estratégia (vazio = «Entrada N»)
export interface Hour_Tab_Entry {
  rule: number;
  name: string;
}

// Horários → Hora de saída: os trades fechados pela hora (Lisboa) a que saíram
export type Hour_Exit_Reason = 'stop_loss' | 'take_profit' | 'trailing_stop' | 'break_even' | 'time' | 'other';
export interface Run_Hour_Exit {
  total: number;
  // A madrugada vai das 00h a esta hora (inclusive)
  earlyLastHour: number;
  reasons: Hour_Exit_Reason[];
  hours: { hour: number; n: number; byReason: Record<Hour_Exit_Reason, number>; stops: number; wins: number }[];
  entries: (Hour_Tab_Entry & {
    n: number;
    stops: number;
    topStopHours: { hour: number; n: number }[];
    // Minutos do dia (média circular); nulos sem trades
    avgEntry: number | null;
    avgExit: number | null;
    topWinHour: number | null;
    firstHourStops: number;
    firstHourPct: number | null;
    earlyStops: number;
  })[];
}

// Horários → Por dia da semana: pelo dia (Lisboa, 0 = segunda) em que o trade abriu
export type Hour_Duration_Reason = 'stop_loss' | 'take_profit' | 'trailing_stop' | 'time';
export interface Run_Hour_Weekday {
  total: number;
  entries: Hour_Tab_Entry[];
  durationReasons: Hour_Duration_Reason[];
  days: {
    day: number;
    n: number;
    win: number | null;
    stopsPct: number | null;
    pnl: number | null;
    r: number | null;
    bestEntry: number | null;
    // O P&L de cada entrada (pela regra)
    byEntry: Record<string, number>;
    stopsOpened: number;
    stopsHit: number;
    bars: number | null;
    barsTo: Record<Hour_Duration_Reason, number | null>;
  }[];
}

// Horários → Sazonalidade: os meses (1–12) e os trimestres (1–4), e as partes do mês
export interface Hour_Season_Row {
  index: number;
  // O retorno médio em % (a estratégia e o ativo); nulos sem anos
  strategy: number | null;
  asset: number | null;
  years: number;
}
export interface Run_Hour_Seasonality {
  fromYear: number;
  toYear: number;
  months: Hour_Season_Row[];
  quarters: Hour_Season_Row[];
  monthParts: {
    part: 'start' | 'middle' | 'end' | 'expiry';
    n: number;
    win: number | null;
    r: number | null;
    pnl: number | null;
  }[];
}

// Horários → Noite: os que estão abertos entre as 00h e as 07h (Lisboa) contra os outros
export interface Run_Hour_Night {
  total: number;
  nightEndHour: number;
  earlyLastHour: number;
  night: { n: number; pct: number | null; r: number | null; bars: number | null; earlyStops: number };
  others: { n: number; r: number | null; bars: number | null };
  bands: {
    from: number;
    to: number;
    n: number;
    nightPct: number | null;
    win: number | null;
    r: number | null;
    earlyStops: number;
  }[];
  earlyStopsByHour: { hour: number; n: number }[];
}

// Horários → Por entrada: cada entrada pela hora (Lisboa) a que abriu
export interface Hour_Block_Cell {
  n: number;
  win: number | null;
  r: number | null;
}
export interface Run_Hour_By_Entry {
  minTrades: number;
  blockHours: number;
  entries: (Hour_Tab_Entry & {
    side: 'long' | 'short' | null;
    price: 'market' | 'level';
    // Os dias (0 = segunda) e as horas de Lisboa em que pode entrar; nulos = sem horário
    days: number[] | null;
    hours: number[] | null;
    n: number;
    stops: number;
    byHour: { hour: number; win: number; stop: number; other: number }[];
    blocks: (Hour_Block_Cell | null)[];
  })[];
}

// Sessões e gaps (o simulador calcula-os no fim; nulos nas de antes)
export type Session_City = 'sydney' | 'tokyo' | 'london' | 'new_york';
export type Session_Rule = 'current' | 'weekend_close' | 'no_weekend' | 'ny_close' | 'no_midnight';
export interface Run_Session_World {
  total: number;
  sessions: {
    // Uma cidade ou uma sobreposição (london+new_york, sydney+tokyo)
    session: string;
    members: Session_City[];
    // As horas UTC que houve (uma ou duas, com a mudança de hora)
    utc: { from: number; to: number }[];
    n: number;
    win: number | null;
    stops: number;
    pnl: number | null;
    expectancy: number | null;
    volatility: number | null;
  }[];
  edges: {
    session: Session_City;
    first: number;
    last: number;
    firstN: number;
    firstPnl: number | null;
    lastN: number;
    lastPnl: number | null;
    restPnl: number | null;
  }[];
  rules: {
    outOfSample: boolean;
    rows: {
      rule: Session_Rule;
      n: number;
      returnPct: number;
      maxDrawdownPct: number;
      outPct: number | null;
    }[];
  } | null;
}
export type Session_Moment = 'ny_open' | 'daily' | 'london_open' | 'ny_close';
export interface Run_Session_Moments {
  total: number;
  charts: {
    moment: Session_Moment;
    zone: string;
    hour: number;
    minute: number;
    bars: { offset: number; n: number; pnl: number | null }[];
  }[];
  moments: {
    moment: Session_Moment;
    lisbon: string[];
    count: number;
    held: number;
    pct: number | null;
    pnl: number | null;
    n: number;
  }[];
}
export type Work_Period = 'work' | 'morning' | 'evening' | 'night' | 'weekend';
export interface Run_Session_Work {
  total: number;
  workFrom: number;
  workTo: number;
  periods: {
    period: Work_Period;
    weekPct: number;
    n: number;
    per100h: number | null;
    win: number | null;
    pnl: number | null;
  }[];
  seasons: {
    season: 'winter' | 'summer';
    offset: number;
    n: number;
    win: number | null;
    r: number | null;
    expectancy: number | null;
    pnl: number | null;
  }[];
  better: 'winter' | 'summer' | null;
  weekdays: number;
  weekendDays: number;
  hours: { hour: number; weekday: number | null; weekend: number | null }[];
}
export type Weekend_Window = 'friday_night' | 'saturday' | 'sunday' | 'sunday_open';
export type Weekend_Group = 'same_day' | 'cross_daily' | 'cross_weekend' | 'long' | 'short' | 'all';
export interface Run_Session_Weekend {
  total: number;
  candles: number;
  mondays: number;
  meanMove: number | null;
  biggest: { day: number; pct: number } | null;
  crossDaily: number;
  crossDailyPct: number | null;
  crossWeekend: number;
  gapStops: number;
  gapCost: number | null;
  recent: { day: number; pct: number }[];
  byWeekday: { day: number; n: number; pct: number | null }[];
  windows: {
    window: Weekend_Window;
    volumeVsWeek: number | null;
    n: number;
    r: number | null;
    pnl: number | null;
  }[];
  groups: { group: Weekend_Group; n: number; pnl: number | null; stops: number; gaps: number }[];
}
export interface Run_Session_Liquidity {
  total: number;
  spread: number | null;
  slippage: number | null;
  hours: { hour: number; volume: number | null; spread: number | null; slippage: number | null; trades: number }[];
  sessions: {
    session: string;
    from: number;
    to: number;
    volumeVsMean: number | null;
    spread: number | null;
    slippage: number | null;
    trades: number;
  }[];
}

export interface Run_Overview {
  cards: Overview_Cards;
  series: Record<Overview_Key, Overview_Series>;
  // As janelas das linhas a rolar, em dias
  windows: { sharpe: number; rolling: number };
  // Nas de antes do «Estado atual» não vem
  current?: Overview_Current;
  // O capital e o do buy & hold (o inicial e cada depósito no ativo), um ponto por semana; nas de antes não vem
  equity?: { t: number[]; strategy: number[]; buyHold: number[] };
}

export interface Simulation_Run {
  id: string;
  timeframe: Timeframe;
  fromDate: string;
  toDate: string;
  // Versão 3: entries com as suas saídas. A 2 tinha stop, take profit e
  // condições de saída gerais; a 1 uma direção e condições soltas
  strategy: Simulation_Options_Payload & {
    version?: number;
    initialCapital: number;
    feePct: number;
    // Sem elas (simulações antigas), a feePct nos dois lados
    feeMode?: Fee_Mode;
    feeEntryPct?: number;
    feeExitPct?: number;
    indicators?: Indicator_Payload[];
    stopLossPct?: number | null;
    takeProfitPct?: number | null;
    entries?: Entry_Payload[];
    side?: Side;
    conditions?: Condition_Payload[];
    exitConditions?: Condition_Payload[];
  };
  status: Run_Status;
  progress: number;
  progressInfo: Run_Progress_Info | null;
  startedAt: string | null;
  result: Simulation_Result | null;
  // Visão geral → Números principais (o simulador calcula-os no fim); nulo nas de antes
  overview: Run_Overview | null;
  // Horários → Hora × dia (o simulador calcula-o no fim); nulo nas de antes
  hourMap: Run_Hour_Map | null;
  // Horários → as 6 melhores e piores combinações dia + hora; nulo nas de antes
  hourRanking: Run_Hour_Ranking | null;
  // Horários → Hora de entrada (o simulador calcula-o no fim); nulo nas de antes
  hourEntry: Run_Hour_Entry | null;
  hourExit: Run_Hour_Exit | null;
  hourWeekday: Run_Hour_Weekday | null;
  hourSeasonality: Run_Hour_Seasonality | null;
  hourNight: Run_Hour_Night | null;
  hourByEntry: Run_Hour_By_Entry | null;
  // Sessões e gaps → Sessões mundiais, Momentos-chave, Horário de trabalho, Fins de semana e gaps, Liquidez
  sessionWorld: Run_Session_World | null;
  sessionMoments: Run_Session_Moments | null;
  sessionWork: Run_Session_Work | null;
  sessionWeekend: Run_Session_Weekend | null;
  sessionLiquidity: Run_Session_Liquidity | null;
  error: string | null;
  instrument: {
    id: string;
    source: string;
    type: Instrument_Type;
    symbol: string;
    quote: string;
    metadata?: Instrument_Metadata | null;
    asset: { ticker: string | null };
  };
  download: {
    // Onde começam as velas: o aquecimento dos indicadores, antes do período
    fromDate?: string;
    status: Run_Status;
    monthsDone: number;
    monthsTotal: number;
    currentMonth: string | null;
    candles?: number;
    startedAt?: string | null;
    error: string | null;
  };
}

// Onde vai a simulação a correr (o simulador grava-o): a fase, as velas, os
// trades e a hora prevista do fim
export type Run_Phase = 'loading' | 'simulating' | 'saving';
export interface Run_Progress_Info {
  phase: Run_Phase;
  bars?: number;
  trades?: number;
  // ms UTC
  estimatedEndAt?: number | null;
}

export type Exit_Reason =
  | 'stop_loss'
  | 'trailing_stop'
  | 'break_even'
  | 'take_profit'
  | 'signal'
  | 'time'
  | 'liquidation'
  | 'opposite'
  | 'excluded'
  | 'end';

export interface Simulation_Trade {
  index: number;
  entryRule: number;
  side: Side;
  entryTime: string;
  entryPrice: number;
  exitTime: string;
  exitPrice: number;
  exitReason: Exit_Reason;
  exitRule: number | null;
  quantity: number;
  pnl: number;
  pnlPct: number;
  fees: number;
  equity: number;
  // Pago (negativo = recebido), já descontado no pnl
  funding?: number;
  // 4.7: a excursão adversa e a favorável em % do preço de entrada e as velas
  // abertas (nulas nas simulações anteriores)
  maePct?: number | null;
  mfePct?: number | null;
  bars?: number | null;
  // As saídas parciais antes da final (nulo sem elas)
  partials?: { time: number; price: number; quantity: number; pnl: number }[] | null;
  // Os reforços (a quantity do trade é a inicial; n = o nº do reforço; nulo sem eles)
  adds?: { time: number; price: number; quantity: number; n?: number }[] | null;
  // Por onde andou o stop (ajustes e passagem à entrada), a começar no da entrada; nulo se não mexeu
  stopMoves?: { time: number; level: number }[] | null;
  // A distância ao stop ao entrar, em % (o risco, 1R), e o resultado em R; nulos sem
  // stop e nas simulações anteriores
  stopPct?: number | null;
  rMultiple?: number | null;
}

// Por onde se ordenam os trades: a entrada, o P&L, o P&L em % ou as velas abertas
export type Trades_Sort = 'index' | 'pnl' | 'pnlPct' | 'bars';

// Quantos por página e por que ordem (asc = pela entrada; desc = o mais recente, ou o maior, primeiro)
export interface Trades_Options {
  pageSize?: number;
  order?: 'asc' | 'desc';
  sort?: Trades_Sort;
}
