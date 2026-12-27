import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SOFTWARE_COLOR_COUNT } from '../softwareOptions';

/** Uma etiqueta nova do software da empresa (o nome é único na empresa). */
export class CreateSoftwareLabelDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name: string;

  // O índice de um token `software-label-N`
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(SOFTWARE_COLOR_COUNT - 1)
  color?: number;
}

export class UpdateSoftwareLabelDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(SOFTWARE_COLOR_COUNT - 1)
  color?: number;
}
