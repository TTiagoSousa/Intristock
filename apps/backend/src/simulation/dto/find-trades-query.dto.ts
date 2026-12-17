import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination';

// stop_loss, take_profit, liquidation, opposite, excluded, end, signal (qualquer
// saída com condição) ou signal:N (a saída N da entrada)
export const EXIT_KEY =
  /^(stop_loss|trailing_stop|break_even|take_profit|time|liquidation|opposite|excluded|end|signal|signal:[1-5])$/;

// Por onde se ordena: a ordem de entrada (por omissão), o resultado ou as velas abertas
export const TRADE_SORTS = ['index', 'pnl', 'pnlPct', 'bars'] as const;
export type Trade_Sort = (typeof TRADE_SORTS)[number];

/** Os trades de uma simulação, com os filtros da página Trades. */
export class FindTradesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  entryRule?: number;

  @IsOptional()
  @Matches(EXIT_KEY)
  exit?: string;

  @IsOptional()
  @IsIn(['long', 'short'])
  side?: 'long' | 'short';

  // Os que fecharam a ganhar (P&L > 0) ou os outros
  @IsOptional()
  @IsIn(['win', 'loss'])
  result?: 'win' | 'loss';

  // Abertos a partir deste instante (inclusive) e antes deste (exclusive): o dia,
  // o mês ou o trimestre já vêm do ecrã no fuso da simulação
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  // O resultado em % entre estes dois (inclusive)
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  minPnlPct?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  maxPnlPct?: number;

  @IsOptional()
  @IsIn(TRADE_SORTS)
  sort?: Trade_Sort;

  // asc por omissão; desc = do mais recente (ou do maior) para trás
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}
