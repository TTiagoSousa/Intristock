import { FindTradesQueryDto } from '../dto/find-trades-query.dto';
import { TradeFilter } from '../repositories/simulation-repository';

// Os filtros da página dos trades no formato do repositório (a saída signal:N
// parte-se no motivo e no número)
export function tradeFilterOf(query: FindTradesQueryDto): TradeFilter {
  const [exitReason, exitRule] = query.exit?.split(':') ?? [];
  return {
    entryRule: query.entryRule,
    exitReason,
    exitRule: exitRule ? Number(exitRule) : undefined,
    side: query.side,
    result: query.result,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    minPnlPct: query.minPnlPct,
    maxPnlPct: query.maxPnlPct,
  };
}
