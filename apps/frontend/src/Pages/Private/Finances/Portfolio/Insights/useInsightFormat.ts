import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrencyFormat } from '../../../../../Hooks/useCurrencyFormat';
import { localeOf } from '../../../../../utils/locale';

/**
 * Os formatos das páginas de leitura do portefólio, todos no locale da língua: o dinheiro (com e sem sinal), as
 * percentagens (que já vêm em %, como 12,4), as quantidades, os meses e os dias, e a cor de um ganho ou perda.
 */
export const useInsightFormat = (code: string) => {
  const { i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  return useMemo(() => {
    const signedPercent = new Intl.NumberFormat(locale, {
      style: 'percent',
      maximumFractionDigits: 2,
      signDisplay: 'exceptZero',
    });
    const percent = new Intl.NumberFormat(locale, {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    const quantity = new Intl.NumberFormat(locale, { maximumFractionDigits: 8 });
    const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
    const month = new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit', timeZone: 'UTC' });
    const longMonth = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
    const day = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const money = (value: number | null | undefined, currency: string | { shortCode: string } = code) =>
      value === null || value === undefined
        ? '—'
        : formatIn(value, typeof currency === 'string' ? currency : currency.shortCode);
    return {
      locale,
      money,
      signedMoney: (value: number | null | undefined, currency?: string) =>
        value === null || value === undefined ? '—' : (value > 0 ? '+' : '') + money(value, currency),
      // Uma variação (+12,4 %)
      change: (value: number | null | undefined) =>
        value === null || value === undefined ? '—' : signedPercent.format(value / 100),
      // Uma parte (12,4 %)
      share: (value: number | null | undefined) =>
        value === null || value === undefined ? '—' : percent.format(value / 100),
      quantity: (value: number) => quantity.format(value),
      compact: (value: number) => compact.format(value),
      month: (value: string) => month.format(new Date(`${value}-01T00:00:00Z`)),
      longMonth: (value: string) => longMonth.format(new Date(`${value}-01T00:00:00Z`)),
      shortMonth: (value: string) => shortMonth.format(new Date(`${value}-01T00:00:00Z`)),
      day: (value: string) => day.format(new Date(`${value.slice(0, 10)}T00:00:00Z`)),
      tone: (value: number | null | undefined) =>
        value === null || value === undefined || Math.abs(value) < 0.005
          ? ''
          : value > 0
            ? 'Portfolio_In'
            : 'Portfolio_Loss',
    };
  }, [locale, code, formatIn]);
};
