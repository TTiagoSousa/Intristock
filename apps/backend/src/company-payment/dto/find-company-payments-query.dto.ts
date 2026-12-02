import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination';

export {
  DEFAULT_TAKE as DEFAULT_PAYMENTS_TAKE,
  MAX_TAKE as MAX_PAYMENTS_TAKE,
} from 'src/common/pagination';

/**
 * A lista paginada dos pagamentos, com dois filtros opcionais (os seletores que
 * pesquisam no servidor, como a compra de onde veio um ativo): `q` procura na
 * referência, no fornecedor e no membro; `paymentType` só um tipo.
 */
export class FindCompanyPaymentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(['pay', 'receive', 'internal_transfer'])
  paymentType?: 'pay' | 'receive' | 'internal_transfer';
}
