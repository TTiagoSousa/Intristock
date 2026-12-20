import { resolvePagination } from 'src/common/pagination';
import { FindTradesQueryDto } from '../dto/find-trades-query.dto';
import { PrismaSimulationRepository } from '../repositories/prisma/prisma-simulation-repository';
import { findSimulation } from './findSimulation';
import { tradeFilterOf } from './tradeFilterOf';

// Os trades de uma simulação, dez de cada vez, pela ordem pedida (por omissão a
// de entrada) e com os filtros da página Trades
export async function findSimulationTrades(
  userId: string,
  id: string,
  query: FindTradesQueryDto,
  repository: PrismaSimulationRepository,
) {
  await findSimulation(userId, id, repository);
  const { skip, take } = resolvePagination(query);

  return repository.findTrades(
    id,
    skip,
    take,
    tradeFilterOf(query),
    query.order ?? 'asc',
    query.sort ?? 'index',
  );
}
