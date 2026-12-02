import { ForbiddenException } from '@nestjs/common';

/**
 * Sem `data.personal`, quem gere as Leads não filtra nem faz automações sobre as colunas pessoais (o quadro e as
 * automações leem-nas sem •••: um filtro «Telefone é 912…» dizia a quem não as vê que linha tem esse número). Vale
 * para a pesquisa da secção, que procura em todas as colunas: com colunas pessoais na origem, só quem as vê a muda.
 * `filters` vem no formato dos filtros das linhas (`{ column, op, … }`); o resto (mal formado) valida-se depois.
 */
export function assertNoPersonalColumns(
  input: { filters?: unknown; search?: string | null },
  columns: { key: string; label: string; personal: boolean }[],
  what: 'filters' | 'rule',
) {
  const personal = new Map(columns.filter((c) => c.personal).map((c) => [c.key, c.label]));
  if (!personal.size) return;
  if (Array.isArray(input.filters)) {
    for (const item of input.filters) {
      const column = (item ?? {}) as { column?: unknown };
      const label = typeof column.column === 'string' ? personal.get(column.column) : undefined;
      if (label === undefined) continue;
      throw new ForbiddenException(
        what === 'rule'
          ? `Só quem vê os dados pessoais faz automações com a coluna «${label}»`
          : `Só quem vê os dados pessoais filtra pela coluna «${label}»`,
      );
    }
  }
  if (input.search?.trim()) throw new ForbiddenException('A pesquisa da secção procura também nas colunas pessoais: só quem as vê a muda');
}
