import { lisbonToDate } from '../schedule/lisbonToDate';

const DAY_FIRST =
  /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T](\d{1,2}):(\d{2}))?$/;
const ISO_LOCAL =
  /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/;

/**
 * Uma data escrita de qualquer maneira: um `Date`, um ISO com fuso, `AAAA-MM-DD [HH:mm]` ou
 * `DD/MM/AAAA [HH:mm]` (sem fuso, à hora de Lisboa) ou milissegundos. Inválida: null.
 */
export function parseLooseDate(value: unknown): Date | null {
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  const local = ISO_LOCAL.exec(text);
  if (local)
    return lisbonToDate(
      Number(local[1]),
      Number(local[2]),
      Number(local[3]),
      Number(local[4] ?? 0),
      Number(local[5] ?? 0),
    );
  const dayFirst = DAY_FIRST.exec(text);
  if (dayFirst)
    return lisbonToDate(
      Number(dayFirst[3]),
      Number(dayFirst[2]),
      Number(dayFirst[1]),
      Number(dayFirst[4] ?? 0),
      Number(dayFirst[5] ?? 0),
    );
  if (!/\d{4}/.test(text)) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}
