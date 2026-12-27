import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { MAX_PAYMENT_MONTHS } from 'src/company-payment/dto/monthly-payments-query.dto';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export class CompanyGroupQueryDto {
  // Quantos meses para trás, o atual incluído (por omissão 12)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAYMENT_MONTHS)
  months?: number;

  // Um intervalo à mão, `YYYY-MM` a `YYYY-MM` (os dois inclusive): substitui `months`
  @IsOptional()
  @Matches(MONTH)
  from?: string;

  @IsOptional()
  @Matches(MONTH)
  to?: string;
}
