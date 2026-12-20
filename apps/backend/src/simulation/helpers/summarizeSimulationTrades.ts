import { FindTradesQueryDto } from '../dto/find-trades-query.dto';
import { PrismaSimulationRepository } from '../repositories/prisma/prisma-simulation-repository';
import { findSimulation } from './findSimulation';
import { tradeFilterOf } from './tradeFilterOf';

// Os números dos trades do filtro (o Diário): quantos, a win rate e a expectancy
// em R dos fechados, e os que ficaram abertos no fim (saída `end`). A paginação e a
// ordem da query não contam
export async function summarizeSimulationTrades(
  userId: string,
  id: string,
  query: FindTradesQueryDto,
  repository: PrismaSimulationRepository,
) {
  await findSimulation(userId, id, repository);
  const summary = await repository.summarizeTrades(id, tradeFilterOf(query));
  return {
    total: summary.total,
    closed: summary.closed,
    wins: summary.wins,
    winRate: summary.closed > 0 ? (summary.wins / summary.closed) * 100 : null,
    // Só os trades com stop têm R; sem nenhum, não há expectancy
    expectancyR: summary.rTrades > 0 ? summary.avgR : null,
    rTrades: summary.rTrades,
    open: summary.open,
  };
}
