import { useTranslation } from 'react-i18next';
import { hourLabel } from './factsheetFormat';
import { useHourFormat } from './hourTabFormat';

// As sub-abas das Sessões e gaps: os formatos dos Horários mais as % com casas fixas, os pontos
// percentuais e os nomes das sessões

export const useSessionFormat = (unit: string, language: string) => {
  const { t } = useTranslation();
  const base = useHourFormat(unit, language);
  const fixed = (digits: number) =>
    new Intl.NumberFormat(language, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const sign = (value: number, text: string, digits: number) =>
    Number(value.toFixed(digits)) === 0 ? text : `${value > 0 ? '+' : '−'}${text}`;
  // Uma % com `digits` casas (sem sinal)
  const pctN = (value: number | null, digits: number) => (value == null ? '—' : `${fixed(digits).format(value)}%`);
  // Uma % com sinal e uma casa
  const signed = (value: number | null, digits = 1) =>
    value == null ? '—' : sign(value, `${fixed(digits).format(Math.abs(value))}%`, digits);
  // Pontos percentuais com sinal
  const pp = (value: number | null) =>
    value == null ? '—' : sign(value, `${fixed(1).format(Math.abs(value))} ${t('trading.sessionPp')}`, 1);
  // Uma cidade ou uma sobreposição («Londres + Nova Iorque»)
  const session = (members: string[]) => members.map((city) => t(`trading.sessionCity_${city}`)).join(' + ');
  // As horas UTC que houve, «22h–07h / 21h–06h»
  const utcHours = (ranges: { from: number; to: number }[]) =>
    ranges.length ? ranges.map((range) => `${hourLabel(range.from)}–${hourLabel(range.to)}`).join(' / ') : '—';
  return { ...base, pctN, signed, pp, session, utcHours };
};
