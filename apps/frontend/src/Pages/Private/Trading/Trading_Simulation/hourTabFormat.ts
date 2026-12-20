import { useTranslation } from 'react-i18next';
import type { Hour_Tab_Entry } from '../../../../Hooks/Trading/simulationRun';

// Os separadores dos Horários: as cores das entradas, o eixo das horas, os formatos e os dias

// As cores das entradas, pela ordem da estratégia (tokens …-series-1..6)
const SERIES = 6;
export const seriesOf = (index: number) => (index % SERIES) + 1;

// O eixo das 24 horas com uma hora sim, outra não
export const EVERY_OTHER_HOUR = { format: (label: string, index: number) => (index % 2 === 0 ? label : '') };

// Os formatos na língua do ecrã: inteiros, uma casa, com sinal e a moeda, em R e a cor do sinal
export const useHourFormat = (unit: string, language: string, entries: Hour_Tab_Entry[] = []) => {
  const { t } = useTranslation();
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const twoDigits = new Intl.NumberFormat(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = (value: number, text: string, digits: number) =>
    Number(value.toFixed(digits)) === 0 ? text : `${value > 0 ? '+' : '−'}${text}`;
  const money = (value: number | null) =>
    value == null ? '—' : sign(value, `${number.format(Math.abs(value))} ${unit}`, 0);
  const rValue = (value: number | null) =>
    value == null ? '—' : sign(value, `${twoDigits.format(Math.abs(value))}R`, 2);
  const pct = (value: number | null, format = number) => (value == null ? '—' : `${format.format(value)}%`);
  const signedPct = (value: number | null) =>
    value == null ? '—' : sign(value, `${decimal.format(Math.abs(value))}%`, 1);
  const tone = (value: number | null) => (value == null || value === 0 ? '' : value > 0 ? 'Positive' : 'Negative');
  const entryName = (rule: number) =>
    entries.find((entry) => entry.rule === rule)?.name || t('trading.hourEntryEntry', { n: rule });
  const entryIndex = (rule: number) =>
    Math.max(
      0,
      entries.findIndex((entry) => entry.rule === rule),
    );
  // Os minutos do dia como 11h40
  const clock = (minutes: number | null) => {
    if (minutes == null) return '—';
    const total = Math.round(minutes) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}h${String(total % 60).padStart(2, '0')}`;
  };
  return { number, decimal, money, rValue, pct, signedPct, tone, entryName, entryIndex, clock };
};

// Os nomes dos dias da semana (0 = segunda) na língua do ecrã
const MONDAY_MS = Date.UTC(2024, 0, 1);
export const weekdayNames = (language: string, width: 'short' | 'long') =>
  Array.from({ length: 7 }, (_, day) =>
    new Intl.DateTimeFormat(language, { weekday: width, timeZone: 'UTC' }).format(
      new Date(MONDAY_MS + day * 86_400_000),
    ),
  );
