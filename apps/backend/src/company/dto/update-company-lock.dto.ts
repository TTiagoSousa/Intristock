import { IsDateString, IsOptional, ValidateIf } from 'class-validator';

// Fechar os períodos até um dia (inclusive), ou reabrir tudo com `null`
export class UpdateCompanyLockDto {
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString({ strict: true })
  lockedUntil: string | null;
}
