import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination';
import {
  PAYMENT_STATUSES,
  PAYMENT_TYPES,
  PaymentStatus,
  PaymentType,
} from './create-company-payment.dto';

export {
  DEFAULT_TAKE as DEFAULT_PAYMENTS_TAKE,
  MAX_TAKE as MAX_PAYMENTS_TAKE,
} from 'src/common/pagination';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// A ordem da lista: pela data ou pelo valor (na moeda do pagamento), a subir ou a descer
export const PAYMENT_SORTS = [
  'date_desc',
  'date_asc',
  'amount_desc',
  'amount_asc',
] as const;
export type PaymentSort = (typeof PAYMENT_SORTS)[number];

/**
 * A lista paginada dos pagamentos e os filtros dela, todos opcionais: `q`
 * procura na referência, no fornecedor e no membro; `paymentType` e `status` um
 * tipo e um estado; `from`/`to` os dias (YYYY-MM-DD, inclusive); o fornecedor ou
 * o grupo dele, a conta bancária (de origem ou de destino), a moeda e o
 * software; `sort` a ordem (por omissão a data, do mais recente).
 */
export class FindCompanyPaymentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(PAYMENT_TYPES)
  paymentType?: PaymentType;

  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  status?: PaymentStatus;

  @IsOptional()
  @Matches(DAY)
  from?: string;

  @IsOptional()
  @Matches(DAY)
  to?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsUUID()
  supplierGroupId?: string;

  @IsOptional()
  @IsUUID()
  bankAccountId?: string;

  @IsOptional()
  @IsUUID()
  currencyId?: string;

  @IsOptional()
  @IsUUID()
  softwareId?: string;

  @IsOptional()
  @IsIn(PAYMENT_SORTS)
  sort?: PaymentSort;
}
