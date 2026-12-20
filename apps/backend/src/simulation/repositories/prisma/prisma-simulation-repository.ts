import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client/client';
import {
  CreateSimulationInput,
  SimulationRepository,
  TradeFilter,
  TradeSort,
  TradeSummary,
} from '../simulation-repository';
import { ACTIVE_RUN_STATUSES } from '../../helpers/runStatus';
import { ACTIVE_STATUSES as ACTIVE_LIVE_STATUSES } from 'src/live-test/helpers/liveTestStatus';

// O where dos trades de um filtro (a lista e os números usam o mesmo)
function tradeWhere(
  runId: string,
  filter: TradeFilter,
): Prisma.SimulationTradeWhereInput {
  return {
    runId,
    entryRule: filter.entryRule,
    exitReason: filter.exitReason,
    exitRule: filter.exitRule,
    side: filter.side,
    pnl:
      filter.result === 'win'
        ? { gt: 0 }
        : filter.result === 'loss'
          ? { lte: 0 }
          : undefined,
    entryTime:
      filter.from || filter.to
        ? { gte: filter.from, lt: filter.to }
        : undefined,
    pnlPct:
      filter.minPnlPct != null || filter.maxPnlPct != null
        ? { gte: filter.minPnlPct, lte: filter.maxPnlPct }
        : undefined,
  };
}

// Uma das simulações a apagar mudou entretanto (começou a correr ou ganhou um
// teste ao vivo ativo): a transação volta atrás e nada se apaga
class RunsChangedError extends Error {}

const RUN_INCLUDE = {
  instrument: {
    select: {
      id: true,
      source: true,
      type: true,
      symbol: true,
      quote: true,
      metadata: true,
      asset: { select: { ticker: true } },
    },
  },
  download: {
    select: {
      // onde começam as velas: o aquecimento dos indicadores, antes do período
      fromDate: true,
      status: true,
      monthsDone: true,
      monthsTotal: true,
      currentMonth: true,
      candles: true,
      startedAt: true,
      error: true,
    },
  },
} as const;

const RUN_LIST_SELECT = {
  id: true,
  timeframe: true,
  fromDate: true,
  toDate: true,
  status: true,
  progress: true,
  progressInfo: true,
  result: true,
  error: true,
  createdAt: true,
  startedAt: true,
  finishedAt: true,
  instrument: {
    select: {
      source: true,
      type: true,
      symbol: true,
      quote: true,
      asset: { select: { ticker: true } },
    },
  },
  download: {
    select: {
      status: true,
      monthsDone: true,
      monthsTotal: true,
      currentMonth: true,
      startedAt: true,
    },
  },
} as const;

// Só os canais que o downloader e o simulador escutam (LISTEN)
const CHANNELS = ['market_data_download', 'simulation_run'];

@Injectable()
export class PrismaSimulationRepository implements SimulationRepository {
  // Dentro de `locked` já há uma transação (o cliente dela não abre outra)
  private inTransaction = false;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Corre `work` numa transação com um advisory lock (`key`, como
   * `queue:<utilizador>`): dois pedidos com a mesma chave esperam um pelo
   * outro, e o segundo já conta o que o primeiro criou. O `work` recebe o
   * repositório dentro da transação.
   */
  locked<T>(
    key: string,
    work: (repository: PrismaSimulationRepository) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`simulation:${key}`}::text))`;
        const repository = new PrismaSimulationRepository(
          tx as unknown as PrismaService,
        );
        repository.inTransaction = true;
        return work(repository);
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }

  async findInstrumentById(id: string) {
    return this.prisma.instrument.findUnique({ where: { id } });
  }

  // O download e a simulação nascem juntos: uma simulação sem o seu download
  // ficava na fila para sempre
  async createRun(data: CreateSimulationInput) {
    if (this.inTransaction) return this.insertRun(this.prisma, data);
    return this.prisma.$transaction((tx) =>
      this.insertRun(tx as unknown as PrismaService, data),
    );
  }

  private async insertRun(tx: PrismaService, data: CreateSimulationInput) {
    const download = await tx.marketDataDownload.create({
      data: {
        userId: data.userId,
        instrumentId: data.instrumentId,
        fromDate: data.dataFromDate,
        toDate: data.toDate,
        monthsTotal: data.monthsTotal,
      },
    });

    return tx.simulationRun.create({
      data: {
        userId: data.userId,
        instrumentId: data.instrumentId,
        downloadId: download.id,
        timeframe: data.timeframe,
        fromDate: data.fromDate,
        toDate: data.toDate,
        strategy: data.strategy,
      },
      include: RUN_INCLUDE,
    });
  }

  async findInstrumentsByIds(ids: string[]) {
    return this.prisma.instrument.findMany({ where: { id: { in: ids } } });
  }

  async findRun(id: string, userId: string) {
    return this.prisma.simulationRun.findFirst({
      where: { id, userId },
      include: RUN_INCLUDE,
    });
  }

  async findRuns(userId: string, skip: number, take: number) {
    const where = { userId };
    const [items, total] = await Promise.all([
      this.prisma.simulationRun.findMany({
        where,
        select: RUN_LIST_SELECT,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.simulationRun.count({ where }),
    ]);
    return { items, total };
  }

  async findTrades(
    runId: string,
    skip: number,
    take: number,
    filter: TradeFilter,
    order: 'asc' | 'desc' = 'asc',
    sort: TradeSort = 'index',
  ) {
    const where = tradeWhere(runId, filter);
    // Empates (e as velas nulas das antigas) pela ordem de entrada
    const orderBy: Prisma.SimulationTradeOrderByWithRelationInput[] =
      sort === 'index'
        ? [{ index: order }]
        : sort === 'bars'
          ? [{ bars: { sort: order, nulls: 'last' } }, { index: 'asc' }]
          : [{ [sort]: order }, { index: 'asc' }];
    const [items, total] = await Promise.all([
      this.prisma.simulationTrade.findMany({
        where,
        orderBy,
        skip,
        take,
      }),
      this.prisma.simulationTrade.count({ where }),
    ]);
    return { items, total };
  }

  // Os números dos trades do filtro: os fechados (sem os `end`, que ficaram abertos
  // no fim) contam para a win rate e a expectancy
  async summarizeTrades(
    runId: string,
    filter: TradeFilter,
  ): Promise<TradeSummary> {
    const where = tradeWhere(runId, filter);
    const closed: Prisma.SimulationTradeWhereInput = {
      AND: [where, { exitReason: { not: 'end' } }],
    };
    const [total, closedCount, wins, r, open] = await Promise.all([
      this.prisma.simulationTrade.count({ where }),
      this.prisma.simulationTrade.count({ where: closed }),
      this.prisma.simulationTrade.count({
        where: { AND: [closed, { pnl: { gt: 0 } }] },
      }),
      this.prisma.simulationTrade.aggregate({
        where: { AND: [closed, { r: { not: null } }] },
        _avg: { r: true },
        _count: { r: true },
      }),
      this.prisma.simulationTrade.findMany({
        where: { AND: [where, { exitReason: 'end' }] },
        orderBy: { index: 'asc' },
        select: { index: true, entryRule: true, side: true, r: true },
      }),
    ]);
    return {
      total,
      closed: closedCount,
      wins,
      rTrades: r._count.r,
      avgR: r._avg.r,
      open,
    };
  }

  // Todos, para o gráfico: só o que ele desenha
  findChartTrades(runId: string) {
    return this.prisma.simulationTrade.findMany({
      where: { runId },
      orderBy: { index: 'asc' },
      select: {
        index: true,
        entryRule: true,
        side: true,
        entryTime: true,
        entryPrice: true,
        exitTime: true,
        exitPrice: true,
        exitReason: true,
        exitRule: true,
        quantity: true,
        pnlPct: true,
        partials: true,
        adds: true,
        stopMoves: true,
      },
    });
  }

  async findRunStatus(id: string, userId: string) {
    return this.prisma.simulationRun.findFirst({
      where: { id, userId },
      select: { id: true, status: true },
    });
  }

  // Na fila: cancela-se logo (só se ainda estiver na fila)
  async cancelQueuedRun(id: string) {
    const { count } = await this.prisma.simulationRun.updateMany({
      where: { id, status: 'queued' },
      data: { status: 'cancelled', finishedAt: new Date(), error: null },
    });
    return count > 0;
  }

  // A correr: o simulador vê o `cancelling`, para-a e passa-a a `cancelled`
  async cancelRunningRun(id: string) {
    const { count } = await this.prisma.simulationRun.updateMany({
      where: { id, status: 'running' },
      data: { status: 'cancelling' },
    });
    return count > 0;
  }

  // As que ocupam a fila ou o simulador (o limite por utilizador)
  async countActiveRuns(userId: string) {
    return this.prisma.simulationRun.count({
      where: { userId, status: { in: [...ACTIVE_RUN_STATUSES] } },
    });
  }

  async findRunsToDelete(ids: string[], userId: string) {
    return this.prisma.simulationRun.findMany({
      where: { id: { in: ids }, userId },
      select: { id: true, status: true, downloadId: true },
    });
  }

  // Os testes ao vivo ainda ativos destas simulações (apagá-las apagava-os)
  async countActiveLiveTests(runIds: string[]) {
    return this.prisma.liveTest.count({
      where: {
        runId: { in: runIds },
        status: { in: [...ACTIVE_LIVE_STATUSES] },
      },
    });
  }

  // As simulações e os pedidos de velas que ficam sem nenhuma (o que está a
  // descarregar fica: o downloader acaba o mês e grava-o para as próximas).
  // Só se apagam as que continuam paradas e sem testes ao vivo ativos: se uma
  // mudou depois da verificação, não se apaga nenhuma (null)
  async deleteRuns(ids: string[], downloadIds: string[]) {
    return this.prisma
      .$transaction(async (tx) => {
        const { count } = await tx.simulationRun.deleteMany({
          where: {
            id: { in: ids },
            status: { notIn: ['running', 'cancelling'] },
            liveTests: {
              none: { status: { in: [...ACTIVE_LIVE_STATUSES] } },
            },
          },
        });
        if (count !== ids.length) throw new RunsChangedError();
        await tx.marketDataDownload.deleteMany({
          where: {
            id: { in: downloadIds },
            status: { not: 'running' },
            simulations: { none: {} },
          },
        });
        return count;
      })
      .catch((error: unknown) => {
        if (error instanceof RunsChangedError) return null;
        throw error;
      });
  }

  async notify(channel: string, id: string) {
    if (!CHANNELS.includes(channel)) {
      throw new Error(`Canal desconhecido: ${channel}`);
    }
    await this.prisma.$executeRaw`SELECT pg_notify(${channel}, ${id})`;
  }
}
