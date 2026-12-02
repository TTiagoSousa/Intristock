import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

// Teto de uma página dos registos pessoais
export const MAX_PAGE_TAKE = 100;

/**
 * Paginação opcional das listas que antes vinham sempre inteiras (os registos
 * das finanças pessoais): sem `page`, a resposta é a de sempre (a lista toda);
 * com ela, `{ items, total }` só com essa página (`take` por página, 10 por omissão).
 */
export class OptionalPageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_TAKE)
  take?: number;
}

/** O salto e o tamanho de uma página pedida, ou nulo sem `page` (a lista toda). */
export function resolveOptionalPage(query: OptionalPageQueryDto) {
  if (!query.page) return null;
  const take = query.take ?? 10;
  return { skip: (query.page - 1) * take, take };
}
