import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination';

export const PRODUCTION_STATUSES = ['draft', 'completed', 'cancelled'] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

// Uma matéria-prima: um item de stock e quanto se gasta dele (na unidade de stock)
export class ProductionInputDto {
  @IsUUID()
  itemId: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity: number;
}

// As horas de uma máquina (um ativo com vida útil em horas)
export class ProductionMachineDto {
  @IsUUID()
  assetId: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10000)
  hours: number;
}

/** Um rascunho de produção: o dia, a peça feita e quantas, o que gasta e a mão de obra. */
export class CreateProductionDto {
  @IsDateString()
  date: string;

  @IsUUID()
  outputItemId: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  outputQuantity: number;

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductionInputDto)
  inputs: ProductionInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductionMachineDto)
  machines?: ProductionMachineDto[];

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  laborCost?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

/** Mudar um rascunho: o que vier substitui (as listas inteiras). */
export class UpdateProductionDto {
  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsUUID()
  outputItemId?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  outputQuantity?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductionInputDto)
  inputs?: ProductionInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductionMachineDto)
  machines?: ProductionMachineDto[];

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  laborCost?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class FindProductionsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(PRODUCTION_STATUSES)
  status?: ProductionStatus;

  // As que fazem este item
  @IsOptional()
  @IsUUID()
  itemId?: string;
}
