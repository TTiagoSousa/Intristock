import { IsIn, IsOptional } from 'class-validator';
import { HoursQueryDto } from 'src/time-tracking/dto/time-tracking.dto';
import { FindCompanyPaymentsQueryDto } from 'src/company-payment/dto/find-company-payments-query.dto';

/** Os registos do banco de horas para o CSV: os filtros da tabela das Horas, sem as páginas. */
export class ExportEntriesQueryDto extends HoursQueryDto {
  @IsOptional()
  @IsIn(['paid', 'unpaid'])
  status?: 'paid' | 'unpaid';
}

/** Os pagamentos para o CSV: os filtros da lista (o `skip`/`take` não contam). */
export class ExportPaymentsQueryDto extends FindCompanyPaymentsQueryDto {}
