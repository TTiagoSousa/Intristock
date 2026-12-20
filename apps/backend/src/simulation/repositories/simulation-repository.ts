import {
  Instrument,
  Prisma,
  SimulationRun,
  SimulationTrade,
} from 'src/generated/prisma/client/client';

export interface CreateSimulationInput {
  userId: string;
  instrumentId: string;
  timeframe: string;
  fromDate: Date;
  toDate: Date;
  strategy: Prisma.InputJsonValue;
  // O download das velas, que começa antes por causa do aquecimento
  dataFromDate: Date;
  monthsTotal: number;
}

export type SimulationRunView = SimulationRun & {
  instrument: Pick<
    Instrument,
    'id' | 'source' | 'type' | 'symbol' | 'quote'
  > & {
    asset: { ticker: string | null };
  };
  download: {
    // onde começam as velas: o aquecimento dos indicadores, antes do período
    fromDate: Date;
    status: string;
    monthsDone: number;
    monthsTotal: number;
    currentMonth: Date | null;
    error: string | null;
  };
};

// Uma linha da lista de simulações: sem a estratégia, que pode ser grande
export type SimulationRunListItem = Pick<
  SimulationRun,
  | 'id'
  | 'timeframe'
  | 'fromDate'
  | 'toDate'
  | 'status'
  | 'progress'
  | 'result'
  | 'error'
  | 'createdAt'
  | 'finishedAt'
> & {
  instrument: Pick<Instrument, 'source' | 'type' | 'symbol' | 'quote'> & {
    asset: { ticker: string | null };
  };
  download: { status: string; monthsDone: number; monthsTotal: number };
};

export type TradeFilter = {
  entryRule?: number;
  exitReason?: string;
  exitRule?: number;
  side?: string;
  // win = P&L > 0; loss = o resto
  result?: 'win' | 'loss';
  // A entrada em [from, to[
  from?: Date;
  to?: Date;
  minPnlPct?: number;
  maxPnlPct?: number;
};

// Os números dos trades de um filtro; os abertos são os que o motor fechou no fim (`end`)
export type TradeSummary = {
  total: number;
  closed: number;
  wins: number;
  rTrades: number;
  avgR: number | null;
  open: Pick<SimulationTrade, 'index' | 'entryRule' | 'side' | 'r'>[];
};

// Por onde se ordenam os trades
export type TradeSort = 'index' | 'pnl' | 'pnlPct' | 'bars';

// Um trade como o gráfico o desenha
export type ChartTrade = Pick<
  SimulationTrade,
  | 'index'
  | 'entryRule'
  | 'side'
  | 'entryTime'
  | 'entryPrice'
  | 'exitTime'
  | 'exitPrice'
  | 'exitReason'
  | 'exitRule'
  | 'quantity'
  | 'pnlPct'
>;

export interface SimulationRepository {
  findInstrumentById(id: string): Promise<Instrument | null>;
  findInstrumentsByIds(ids: string[]): Promise<Instrument[]>;
  createRun(data: CreateSimulationInput): Promise<SimulationRunView>;
  findRun(id: string, userId: string): Promise<SimulationRunView | null>;
  findRuns(
    userId: string,
    skip: number,
    take: number,
  ): Promise<{ items: SimulationRunListItem[]; total: number }>;
  findTrades(
    runId: string,
    skip: number,
    take: number,
    filter: TradeFilter,
    order?: 'asc' | 'desc',
    sort?: TradeSort,
  ): Promise<{ items: SimulationTrade[]; total: number }>;
  summarizeTrades(runId: string, filter: TradeFilter): Promise<TradeSummary>;
  findChartTrades(runId: string): Promise<ChartTrade[]>;
  findRunStatus(
    id: string,
    userId: string,
  ): Promise<Pick<SimulationRun, 'id' | 'status'> | null>;
  cancelQueuedRun(id: string): Promise<boolean>;
  cancelRunningRun(id: string): Promise<boolean>;
  countActiveRuns(userId: string): Promise<number>;
  findRunsToDelete(
    ids: string[],
    userId: string,
  ): Promise<Pick<SimulationRun, 'id' | 'status' | 'downloadId'>[]>;
  countActiveLiveTests(runIds: string[]): Promise<number>;
  // null: uma das simulações começou a correr ou tem um teste ao vivo ativo
  deleteRuns(ids: string[], downloadIds: string[]): Promise<number | null>;
  notify(channel: string, id: string): Promise<void>;
}
