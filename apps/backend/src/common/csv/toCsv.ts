import { Response } from 'express';

/**
 * As exportações em CSV (`GET …/export.csv`): para o Excel em português abrir sem perguntas —
 * UTF-8 com BOM, `;` a separar e linhas em CRLF. As datas vão em ISO (as sem hora, `YYYY-MM-DD`)
 * e os números com `.`, sem separador de milhares, para nenhuma conversão os estragar.
 */
export interface CsvColumn<T> {
  /** O cabeçalho da coluna */
  header: string;
  value: (row: T) => unknown;
  /** `date`: uma data sem hora (`@db.Date`), só o `YYYY-MM-DD` */
  type?: 'date';
}

/** No máximo isto de linhas numa exportação (as que sobram ficam de fora). */
export const CSV_MAX_ROWS = 50_000;

const BOM = '\uFEFF';
const SEPARATOR = ';';
const NEWLINE = '\r\n';

const isDecimal = (
  value: object,
): value is { toFixed: (digits?: number) => string } =>
  'toFixed' in value && typeof value.toFixed === 'function';

/** Um valor numa célula, já escapado. */
export const csvCell = (value: unknown, type?: 'date'): string => {
  if (value === null || value === undefined) return '';
  let text: string;
  if (value instanceof Date) {
    text = Number.isNaN(value.getTime())
      ? ''
      : type === 'date'
        ? value.toISOString().slice(0, 10)
        : value.toISOString();
  } else if (typeof value === 'number') {
    text = Number.isFinite(value) ? String(value) : '';
  } else if (typeof value === 'boolean') {
    text = value ? 'true' : 'false';
  } else if (typeof value === 'object' && isDecimal(value)) {
    // Decimal do Prisma: o toString dá o valor exato com `.`
    text = (value as { toString(): string }).toString();
  } else if (typeof value === 'string') {
    text = value;
  } else {
    text = JSON.stringify(value);
  }
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const lines = [
    columns.map((column) => csvCell(column.header)).join(SEPARATOR),
  ];
  for (const row of rows.slice(0, CSV_MAX_ROWS)) {
    lines.push(
      columns
        .map((column) => csvCell(column.value(row), column.type))
        .join(SEPARATOR),
    );
  }
  return BOM + lines.join(NEWLINE) + NEWLINE;
}

/** Os cabeçalhos de um download CSV. `name` sem extensão (só letras, números, `-` e `_`). */
export const sendCsv = (res: Response, name: string, body: string) => {
  const safe =
    name.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'export';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safe}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(body);
};
