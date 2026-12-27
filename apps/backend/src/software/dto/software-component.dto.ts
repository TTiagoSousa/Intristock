import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  SOFTWARE_COMPONENT_KINDS,
  SOFTWARE_MAX_COMPONENTS,
  SOFTWARE_STATUSES,
  SoftwareComponentKind,
  SoftwareStatus,
} from '../softwareOptions';

const URL_OPTIONS = {
  require_protocol: true,
  protocols: ['http', 'https'],
};
const clearable = (_: unknown, value: unknown) =>
  value !== null && value !== '';

/** Os campos de uma parte, todos opcionais (o PATCH). */
export class UpdateSoftwareComponentDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(SOFTWARE_COMPONENT_KINDS)
  kind?: SoftwareComponentKind;

  @IsOptional()
  @IsIn(SOFTWARE_STATUSES)
  status?: SoftwareStatus;

  @IsOptional()
  @ValidateIf(clearable)
  @IsUrl(URL_OPTIONS)
  @MaxLength(300)
  url?: string | null;

  // O endereço na loja (Google Play, App Store…)
  @IsOptional()
  @ValidateIf(clearable)
  @IsUrl(URL_OPTIONS)
  @MaxLength(300)
  storeUrl?: string | null;

  @IsOptional()
  @ValidateIf(clearable)
  @IsString()
  @MaxLength(40)
  version?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/** Uma parte nova de um software (o site, a app Android…): entra no fim da lista. */
export class CreateSoftwareComponentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  @IsIn(SOFTWARE_COMPONENT_KINDS)
  kind: SoftwareComponentKind;
  @IsOptional()
  @IsIn(SOFTWARE_STATUSES)
  status?: SoftwareStatus;

  @IsOptional()
  @ValidateIf(clearable)
  @IsUrl(URL_OPTIONS)
  @MaxLength(300)
  url?: string | null;

  // O endereço na loja (Google Play, App Store…)
  @IsOptional()
  @ValidateIf(clearable)
  @IsUrl(URL_OPTIONS)
  @MaxLength(300)
  storeUrl?: string | null;

  @IsOptional()
  @ValidateIf(clearable)
  @IsString()
  @MaxLength(40)
  version?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/** A ordem nova das partes: os ids de todas, pela ordem em que ficam. */
export class ReorderSoftwareComponentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(SOFTWARE_MAX_COMPONENTS)
  @IsUUID('all', { each: true })
  ids: string[];
}
