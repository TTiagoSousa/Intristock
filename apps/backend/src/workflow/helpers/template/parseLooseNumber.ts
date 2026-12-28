/**
 * Um número escrito de qualquer maneira: `12`, `12,5`, `1.234,56`, `1,234.56`, `€ 12`,
 * `12 %`. O último separador é o decimal quando há os dois; um só separador seguido de
 * exatamente três algarismos conta como milhares (`1.234`). Sem número: null.
 */
export function parseLooseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean' || value === null || value === undefined)
    return null;
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[^\d,.\-+eE]/g, '');
  if (!/\d/.test(cleaned)) return null;
  let text = cleaned;
  const comma = text.lastIndexOf(',');
  const dot = text.lastIndexOf('.');
  if (comma !== -1 && dot !== -1) {
    const decimal = comma > dot ? ',' : '.';
    const thousands = decimal === ',' ? '.' : ',';
    text = text.split(thousands).join('').replace(decimal, '.');
  } else if (comma !== -1 || dot !== -1) {
    const separator = comma !== -1 ? ',' : '.';
    const parts = text.split(separator);
    text =
      parts.length > 2 || (parts.length === 2 && /^\d{3}$/.test(parts[1]))
        ? parts.join('')
        : parts.join('.');
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}
