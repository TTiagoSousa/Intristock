import { useTranslation } from 'react-i18next';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import type { Audit_Formatters } from './auditText';

type Currency = Parameters<ReturnType<typeof useCurrencyFormat>['formatIn']>[1];

/** Os formatadores dos textos do registo (a moeda é a da empresa). */
export const useAuditFormatters = (currency: Currency): Audit_Formatters => {
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  return {
    t: (key, options) => t(key, options ?? {}),
    has: (key) => i18n.exists(key),
    money: (value) => formatIn(value, currency),
    date: (value) => formatDateOnly(value, locale),
    dateTime: (value) => new Date(value).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }),
  };
};
