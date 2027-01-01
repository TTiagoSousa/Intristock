import { applyDecorators } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

/** Os minutos de espera antes de arquivar (ganham aos dias). */
export const EMAIL_RULE_ARCHIVE_MINUTES = [30, 60, 240, 360] as const;

export class EmailRuleLabelPathDto {
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  // O lixo e o spam são etiquetas do sistema: pô-las manda o email para o lixo ou o spam
  @Matches(/^(?!\s*(trash|spam|lixo)\s*(\/|$))/i, {
    message: 'O lixo e o spam não podem ser etiquetas de uma regra',
  })
  path: string;

  @IsOptional()
  @IsIn(['all_levels', 'last_only'])
  labelMode?: string;
}

/** Uma lista de textos de uma condição (até 50, cada um até 200 caracteres). */
const texts = () =>
  applyDecorators(
    IsOptional(),
    IsArray(),
    ArrayMaxSize(50),
    IsString({ each: true }),
    MaxLength(200, { each: true }),
  );

export class CreateEmailRuleDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsIn(['all', 'any'])
  conditionLogic?: string;

  @texts()
  fromContains?: string[];

  @texts()
  subjectContains?: string[];

  @texts()
  keywords?: string[];

  @texts()
  excludeKeywords?: string[];

  @IsOptional()
  @IsIn(['contains', 'exact', 'regex'])
  matchType?: string;

  @IsOptional()
  @IsIn(['any', 'direct', 'bulk'])
  mailKind?: string;

  /** true = só com anexo; false = só sem anexo; null = tanto faz. */
  @IsOptional()
  @IsBoolean()
  hasAttachment?: boolean | null;

  @IsOptional()
  @IsBoolean()
  markAsRead?: boolean;

  @IsOptional()
  @IsBoolean()
  markAsImportant?: boolean;

  @IsOptional()
  @IsBoolean()
  markAsStarred?: boolean;

  @IsOptional()
  @IsBoolean()
  stopProcessing?: boolean;

  @IsOptional()
  @IsBoolean()
  removeFromInbox?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  removeFromInboxAfterDays?: number | null;

  @IsOptional()
  @IsIn([...EMAIL_RULE_ARCHIVE_MINUTES])
  removeFromInboxAfterMinutes?: number | null;

  @IsOptional()
  @IsBoolean()
  removeOnlyIfRead?: boolean;

  @IsOptional()
  @IsBoolean()
  markAsReadOnRemove?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  starredExpiresAfterDays?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  importantExpiresAfterDays?: number | null;

  @IsOptional()
  @IsBoolean()
  importantExpiresOnStar?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => EmailRuleLabelPathDto)
  labelPaths?: EmailRuleLabelPathDto[];
}

export class UpdateEmailRuleDto extends PartialType(CreateEmailRuleDto) {}

export class ReorderEmailRulesDto {
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true })
  ids: string[];
}

export class RunEmailRulesDto {
  @IsIn(['inbox', 'all'])
  scope: 'inbox' | 'all';
}
