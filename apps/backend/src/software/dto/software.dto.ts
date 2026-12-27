import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SOFTWARE_COLOR_COUNT,
  SOFTWARE_KINDS,
  SOFTWARE_MAX_LABELS,
  SOFTWARE_MAX_TECH,
  SOFTWARE_PRICING_MODELS,
  SOFTWARE_STATUSES,
  SoftwareKind,
  SoftwarePricingModel,
  SoftwareStatus,
} from '../softwareOptions';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const URL_OPTIONS = {
  require_protocol: true,
  protocols: ['http', 'https'],
};
// Um campo de texto opcional que se pode limpar (null ou '')
const clearable = (_: unknown, value: unknown) =>
  value !== null && value !== '';

/** O que o formulário de um software tem além do nome e do tipo (tudo opcional). */
export class SoftwareDetailsDto {
  @IsOptional()
  @IsIn(SOFTWARE_STATUSES)
  status?: SoftwareStatus;

  // Nulo = por decidir
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(SOFTWARE_PRICING_MODELS)
  pricingModel?: SoftwarePricingModel | null;

  @IsOptional()
  @ValidateIf(clearable)
  @IsString()
  @MaxLength(160)
  tagline?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  // O índice de um token `software-color-N`
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(SOFTWARE_COLOR_COUNT - 1)
  color?: number;

  // O responsável: o dono da empresa ou um membro com conta
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  ownerId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SOFTWARE_MAX_TECH)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  techStack?: string[];

  @IsOptional()
  @ValidateIf(clearable)
  @IsString()
  @MaxLength(80)
  license?: string | null;

  @IsOptional()
  @ValidateIf(clearable)
  @IsString()
  @MaxLength(300)
  audience?: string | null;

  @IsOptional()
  @ValidateIf(clearable)
  @IsString()
  @MaxLength(40)
  currentVersion?: string | null;

  @IsOptional()
  @ValidateIf(clearable)
  @IsUrl(URL_OPTIONS)
  @MaxLength(300)
  website?: string | null;

  @IsOptional()
  @ValidateIf(clearable)
  @IsUrl(URL_OPTIONS)
  @MaxLength(300)
  docsUrl?: string | null;

  @IsOptional()
  @ValidateIf(clearable)
  @IsEmail()
  @MaxLength(200)
  supportEmail?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DAY)
  startedAt?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DAY)
  launchedAt?: string | null;

  // As etiquetas da empresa (`/software-labels`); substituem as que tinha
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SOFTWARE_MAX_LABELS)
  @IsUUID('all', { each: true })
  labelIds?: string[];
}

/** Um software novo da empresa: o slug sai do nome (único na empresa). */
export class CreateSoftwareDto extends SoftwareDetailsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  @IsIn(SOFTWARE_KINDS)
  kind: SoftwareKind;
}

/** Tudo opcional; mudar o nome muda o slug. */
export class UpdateSoftwareDto extends SoftwareDetailsDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(SOFTWARE_KINDS)
  kind?: SoftwareKind;
}

/** A página de um software: quantos meses para trás no gráfico por mês. */
export class SoftwareDetailQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  months?: number;
}

/** O painel do software da empresa: quantos meses para trás no gráfico. */
export class SoftwareOverviewQueryDto extends SoftwareDetailQueryDto {}

// Os pagamentos de um software: 10 por página (como a lista dos pagamentos da empresa)
export const SOFTWARE_PAYMENTS_PAGE_SIZE = 10;

/** A lista dos pagamentos de um software, às páginas (`page` a começar em 1). */
export class SoftwarePaymentsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}
