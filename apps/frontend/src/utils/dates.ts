// Datas no dia do browser (não em UTC): o `toISOString()` dá o dia em UTC e,
// entre a meia-noite e a uma da manhã do verão em Portugal, propunha a véspera.

const pad = (n: number) => String(n).padStart(2, '0');

// YYYY-MM-DD de uma data, no dia local
export const localDay = (date: Date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// Hoje, YYYY-MM-DD, no dia local
export const localToday = () => localDay(new Date());

// YYYY-MM de uma data, no mês local
export const localMonth = (date: Date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

// O mês atual, YYYY-MM, no mês local
export const currentMonth = () => localMonth(new Date());

/**
 * Uma data sem hora (as colunas `@db.Date`, que chegam como `2026-11-14` ou
 * `2026-11-14T00:00:00.000Z`) no dia dela: lê-se e escreve-se em UTC, senão num
 * fuso atrás de UTC aparecia a véspera.
 */
export const formatDateOnly = (
  value: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = {},
) => new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale, { ...options, timeZone: 'UTC' });
