import { resolvePagination } from 'src/common/pagination';
import { FindTradesQueryDto } from '../dto/find-trades-query.dto';
import { PrismaSimulationRepository } from '../repositories/prisma/prisma-simulation-repository';
import { findSimulation } from './findSimulation';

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

  const [exitReason, exitRule] = query.exit?.split(':') ?? [];
  return repository.findTrades(
    id,
    skip,
    take,
    {
      entryRule: query.entryRule,
      exitReason,
      exitRule: exitRule ? Number(exitRule) : undefined,
      side: query.side,
      result: query.result,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      minPnlPct: query.minPnlPct,
      maxPnlPct: query.maxPnlPct,
    },
    query.order ?? 'asc',
    query.sort ?? 'index',
  );
}
