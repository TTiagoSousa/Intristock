import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export const BUDGET_PAYMENT_TYPES = ['pay', 'receive'] as const;
export const BUDGET_SCOPES = [
  'all',
  'supplier',
  'supplier_group',
  'software',
] as const;
export type BudgetScope = (typeof BUDGET_SCOPES)[number];

/** Quanto se pode gastar (ou se espera receber) num período, na moeda da empresa. */
export class CreateBudgetDto {
  @IsString()
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsIn(BUDGET_PAYMENT_TYPES)
  paymentType?: (typeof BUDGET_PAYMENT_TYPES)[number];

  @IsDateString()
  periodStart: string;

  @IsDateString()
  periodEnd: string;

  @IsOptional()
  @IsIn(BUDGET_SCOPES)
  scope?: BudgetScope;

  @IsOptional()
  @IsUUID()
  supplierId?: string | null;

  @IsOptional()
  @IsUUID()
  supplierGroupId?: string | null;

  @IsOptional()
  @IsUUID()
  softwareId?: string | null;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;
}
