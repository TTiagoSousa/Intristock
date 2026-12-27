import { useTranslation } from 'react-i18next';
import { isInLockedPeriod } from '../../utils/periodLock';
import { formatDateOnly } from '../../utils/dates';
import { localeOf } from '../../utils/locale';
import './Period_Lock_Badge.scss';

interface Period_Lock_Badge_Props {
  // O dia do registo (o do pagamento, do movimento, da aquisição…)
  date: string | null | undefined;
  // `Company.lockedUntil`
  lockedUntil: string | null | undefined;
}

/** Um cadeado com «Fechado» numa linha que cai num período fechado; fora dele não mostra nada. */
const Period_Lock_Badge = ({ date, lockedUntil }: Period_Lock_Badge_Props) => {
  const { t, i18n } = useTranslation();
  if (!lockedUntil || !isInLockedPeriod(date, lockedUntil)) return null;
  const title = t('periodLock.badgeTitle', { date: formatDateOnly(lockedUntil, localeOf(i18n.language)) });

  return (
    <span className="Pill Period_Lock_Badge" title={title} aria-label={title}>
      <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
        <rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      {t('periodLock.badge')}
    </span>
  );
};

export default Period_Lock_Badge;
