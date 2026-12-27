import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * Os filtros do registo de alterações, todos opcionais: o tipo de registo (`entity`, como
 * `payment`), um registo (`entityId`, o «Histórico» de um pagamento ou de um fornecedor), quem
 * mudou (`userId`), os dias (`from`/`to`, YYYY-MM-DD, inclusive) e a página (de 1, 20 cada).
 */
export class FindCompanyAuditQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  entity?: string;

  @IsOptional()
  @IsUUID()
  entityId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @Matches(DAY)
  from?: string;

  @IsOptional()
  @Matches(DAY)
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}
