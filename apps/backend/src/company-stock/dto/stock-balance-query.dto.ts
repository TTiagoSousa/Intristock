import { IsOptional, Matches } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination';

/** A página do saldo e, opcional, o dia a que se quer (YYYY-MM-DD, inclusive). */
export class StockBalanceQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  asOf?: string;
}
