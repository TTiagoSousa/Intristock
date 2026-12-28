import { lisbonParts } from '../schedule/lisbonParts';

const pad = (value: number, size = 2) => String(value).padStart(size, '0');

/**
 * Uma data à hora de Lisboa num formato com `yyyy`, `yy`, `MM`, `dd`, `HH`, `mm` e `ss`
 * (por omissão `dd/MM/yyyy HH:mm`).
 */
export function formatLisbonDate(date: Date, format = 'dd/MM/yyyy HH:mm') {
  const parts = lisbonParts(date);
  const tokens: Record<string, string> = {
    yyyy: String(parts.year),
    yy: pad(parts.year % 100),
    MM: pad(parts.month),
    dd: pad(parts.day),
    HH: pad(parts.hour),
    mm: pad(parts.minute),
    ss: pad(parts.second),
  };
  return format.replace(/yyyy|yy|MM|dd|HH|mm|ss/g, (token) => tokens[token]);
}
