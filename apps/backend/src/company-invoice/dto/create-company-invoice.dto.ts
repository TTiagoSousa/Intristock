import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const INVOICE_DIRECTIONS = ['payable', 'receivable'] as const;
export type InvoiceDirection = (typeof INVOICE_DIRECTIONS)[number];

// O que se grava; `overdue` não é um estado, calcula-se do `dueDate`
export const INVOICE_STATUSES = [
  'draft',
  'open',
  'partial',
  'paid',
  'cancelled',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

// Ao criar ou editar só se escolhe entre rascunho e emitida; o resto segue as alocações
export const INVOICE_EDITABLE_STATUSES = ['draft', 'open'] as const;

export class InvoiceLineDto {
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsString()
  @MaxLength(300)
  description: string;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  quantity: number;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  unitPrice: number;

  // Um imposto do catálogo (`Tax`): a taxa calcula-se aqui, como num pagamento
  @IsOptional()
  @IsUUID()
  taxId?: string;
}

export class CreateCompanyInvoiceDto {
  @IsIn(INVOICE_DIRECTIONS)
  direction: InvoiceDirection;

  // O fornecedor ou o cliente (os clientes também são fornecedores da empresa)
  @IsUUID()
  supplierId: string;

  @IsString()
  @MaxLength(80)
  number: string;

  @IsDateString()
  issueDate: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  // Sem ela, a da empresa
  @IsOptional()
  @IsUUID()
  currencyId?: string;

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

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines: InvoiceLineDto[];
}
