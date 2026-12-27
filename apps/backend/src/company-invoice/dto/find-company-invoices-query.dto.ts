import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination';
import {
  INVOICE_DIRECTIONS,
  INVOICE_STATUSES,
  InvoiceDirection,
  InvoiceStatus,
} from './create-company-invoice.dto';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const toBoolean = ({ value }: { value: unknown }) =>
  value === true || value === 'true' || value === '1';

/**
 * A lista paginada das faturas (10 por página): a direção, o estado, o fornecedor, só as em
 * atraso (`overdue`), só as que ainda se podem liquidar (`openOnly`: emitidas ou pagas em parte),
 * os dias de emissão (`from`/`to`, inclusive) e `q` no número, nas notas e no fornecedor.
 */
export class FindCompanyInvoicesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(INVOICE_DIRECTIONS)
  direction?: InvoiceDirection;

  @IsOptional()
  @IsIn(INVOICE_STATUSES)
  status?: InvoiceStatus;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  overdue?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  openOnly?: boolean;

  @IsOptional()
  @Matches(DAY)
  from?: string;

  @IsOptional()
  @Matches(DAY)
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
