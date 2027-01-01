import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  SAVINGS_DAY_COUNTS,
  SAVINGS_PENALTIES,
  SAVINGS_PRODUCTS,
  SAVINGS_RENEWALS,
  SAVINGS_TARGETS,
  SAVINGS_TOP_UPS,
  SAVINGS_UNITS,
  SAVINGS_WITHDRAWALS,
} from '../helpers/savings/savingsSchedule';

export class SavingsTierDto {
  // O teto do escalão (vazio = o último, sem teto)
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  upTo?: number | null;

  @Type(() => Number)
  @IsNumber()
  @Min(-10)
  @Max(100)
  ratePct: number;
}

/** Uma taxa a partir de um dia: fixa (com escalões opcionais) ou variável (o indexante + o spread). */
export class SavingsRateDto {
  @IsDateString()
  fromDate: string;

  @IsIn(['fixed', 'variable'])
  kind: 'fixed' | 'variable';

  // A TANB fixa, ou o valor do indexante neste período
  @Type(() => Number)
  @IsNumber()
  @Min(-10)
  @Max(100)
  ratePct: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-10)
  @Max(100)
  spreadPct?: number;

  // A Euribor de 3, 6 ou 12 meses
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn([1, 3, 6, 12])
  indexTenor?: number | null;

  // De quantos em quantos meses se revê (o aviso para escrever o valor novo)
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(120)
  reviewEveryMonths?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SavingsTierDto)
  tiers?: SavingsTierDto[] | null;

  @IsOptional()
  @IsIn(['marginal', 'whole'])
  tierMode?: 'marginal' | 'whole';
}

/** Um reforço programado: o valor de N em N meses, num dia, de uma conta. Com `id`, o que já existe. */
export class SavingsContributionDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  amount: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  everyMonths: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  day: number;

  @IsDateString()
  fromDate: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  toDate?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  bankAccountId?: string | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

// Um valor opcional (nulo = sem limite), nunca negativo
const OptionalAmount = () =>
  applyDecorators(
    IsOptional(),
    ValidateIf((_: unknown, value: unknown) => value !== null),
    Type(() => Number),
    IsNumber(),
    Min(0),
  );

/** As regras do banco de uma conta poupança ou de um depósito, as taxas e os reforços programados. */
export class SavingsPlanDto {
  @IsIn(SAVINGS_PRODUCTS)
  product: (typeof SAVINGS_PRODUCTS)[number];

  @IsUUID()
  currencyId: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  bankAccountId?: string | null;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  termLength?: number | null;

  @IsOptional()
  @IsIn(SAVINGS_UNITS)
  termUnit?: (typeof SAVINGS_UNITS)[number];

  @IsOptional()
  @IsIn(SAVINGS_RENEWALS)
  renewal?: (typeof SAVINGS_RENEWALS)[number];

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  maxRenewals?: number | null;

  @IsOptional()
  @IsIn(SAVINGS_TARGETS)
  maturityTarget?: (typeof SAVINGS_TARGETS)[number];

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  maturityPortfolioId?: string | null;

  @OptionalAmount()
  minOpening?: number | null;

  @OptionalAmount()
  minBalance?: number | null;

  @OptionalAmount()
  maxBalance?: number | null;

  @IsOptional()
  @IsIn(SAVINGS_TOP_UPS)
  topUps?: (typeof SAVINGS_TOP_UPS)[number];

  @OptionalAmount()
  topUpMin?: number | null;

  @OptionalAmount()
  topUpMax?: number | null;

  @OptionalAmount()
  topUpTotalMax?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  topUpUntil?: string | null;

  @IsOptional()
  @IsIn(SAVINGS_WITHDRAWALS)
  withdrawals?: (typeof SAVINGS_WITHDRAWALS)[number];

  @IsOptional()
  @IsIn(SAVINGS_PENALTIES)
  penalty?: (typeof SAVINGS_PENALTIES)[number];

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  penaltyValue?: number | null;

  // 0 = só no fim do prazo
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  payEvery?: number;

  @IsOptional()
  @IsIn(SAVINGS_UNITS)
  payUnit?: (typeof SAVINGS_UNITS)[number];

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  payDay?: number | null;

  @IsOptional()
  @IsBoolean()
  capitalize?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  capitalizeFrom?: string | null;

  @IsOptional()
  @IsIn(['portfolio', 'out'])
  payoutTarget?: 'portfolio' | 'out';

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  payoutPortfolioId?: string | null;

  @IsOptional()
  @IsIn(SAVINGS_DAY_COUNTS)
  dayCount?: (typeof SAVINGS_DAY_COUNTS)[number];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  taxPct?: number;

  // Os juros ficam propostos no dia e só se gravam quando a pessoa confirma o que recebeu
  @IsOptional()
  @IsBoolean()
  confirmPayments?: boolean;

  // Daqui em diante grava-se (o de antes já está registado à mão); sem ele, o início
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  generateFrom?: string | null;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => SavingsRateDto)
  rates: SavingsRateDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SavingsContributionDto)
  contributions?: SavingsContributionDto[];
}

export class SavingsPlanQueryDto {
  // Só mostra o que mudava (não grava)
  @IsOptional()
  @IsIn(['true', 'false'])
  dryRun?: 'true' | 'false';
}

/** Corrigir uma transação de dinheiro (as da conta poupança também: passam a corrigidas). */
export class UpdateCashTransactionDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  amount?: number;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  at?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(500)
  notes?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  bankAccountId?: string | null;
}

/** O que se recebeu num pagamento de juros (confirmar um proposto, ou corrigir um confirmado). */
export class ConfirmSavingsPeriodDto {
  // O bruto que o banco pagou (a taxa pode ter mudado)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  gross: number;

  // A retenção (os 28% do Estado), 0 sem ela
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  tax: number;

  // As despesas do recebimento (uma comissão)
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  fee?: number;

  // O dia em que entrou (sem ele, o do pagamento)
  @IsOptional()
  @IsDateString()
  date?: string;
}
