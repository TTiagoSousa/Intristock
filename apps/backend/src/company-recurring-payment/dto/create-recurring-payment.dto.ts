import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  SOFTWARE_PAYMENT_CATEGORIES,
  SoftwarePaymentCategory,
} from 'src/software/softwareOptions';

export const RECURRING_PAYMENT_TYPES = ['pay', 'receive'] as const;
export const RECURRING_STATUSES = ['active', 'paused', 'ended'] as const;
export type RecurringStatus = (typeof RECURRING_STATUSES)[number];

export const MAX_INTERVAL_MONTHS = 36;

/** Um pagamento que se repete (renda, subscrição, avença). */
export class CreateRecurringPaymentDto {
  @IsString()
  @MaxLength(120)
  name: string;

  @IsIn(RECURRING_PAYMENT_TYPES)
  paymentType: (typeof RECURRING_PAYMENT_TYPES)[number];

  @IsOptional()
  @IsUUID()
  supplierId?: string | null;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  // Sem ela, a da empresa
  @IsOptional()
  @IsUUID()
  currencyId?: string;

  @IsOptional()
  @IsUUID()
  fromBankAccountId?: string | null;

  @IsOptional()
  @IsUUID()
  toBankAccountId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_INTERVAL_MONTHS)
  intervalMonths?: number;

  // O dia do mês (o último nos meses mais curtos)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  dayOfMonth?: number;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string | null;

  @IsOptional()
  @IsUUID()
  softwareId?: string | null;

  @IsOptional()
  @IsIn(SOFTWARE_PAYMENT_CATEGORIES)
  softwareCategory?: SoftwarePaymentCategory | null;

  @IsOptional()
  @IsIn(RECURRING_STATUSES)
  status?: RecurringStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
