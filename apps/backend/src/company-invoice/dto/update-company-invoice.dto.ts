import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  INVOICE_DIRECTIONS,
  INVOICE_EDITABLE_STATUSES,
  InvoiceDirection,
  InvoiceLineDto,
} from './create-company-invoice.dto';

/**
 * Tudo opcional. A direção, o fornecedor, a moeda e as linhas só mudam enquanto nada estiver
 * pago (sem alocações); o número, as datas e as notas mudam sempre.
 */
export class UpdateCompanyInvoiceDto {
  @IsOptional()
  @IsIn(INVOICE_DIRECTIONS)
  direction?: InvoiceDirection;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  number?: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  @IsOptional()
  @IsUUID()
  currencyId?: string;

  // Passar um rascunho a emitida (ou voltar a rascunho, sem nada pago)
  @IsOptional()
  @IsIn(INVOICE_EDITABLE_STATUSES)
  status?: (typeof INVOICE_EDITABLE_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsOptional()
  @IsUUID()
  softwareId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines?: InvoiceLineDto[];
}
