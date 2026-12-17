import { useTranslation } from 'react-i18next';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import type { Time_Owed } from '../../../../Hooks/Companies/useTimeOwed';
import { localeOf } from '../../../../utils/locale';

interface Time_Owed_Hint_Props {
  // `client`: por receber do cliente; `person`: por pagar à pessoa
  side: 'client' | 'person';
  owed: Time_Owed | null;
  // O valor escrito (`null` vazio): vazio grava o das horas
  amount: number | null;
  currencyCode: string;
  // O texto de antes, enquanto o valor em falta não chega
  fallback: string;
}

// Abaixo de um cêntimo é o mesmo valor
const CENT = 0.005;

/**
 * Por baixo do valor no «Recebido» e no «Pagar»: o que falta pagar no período e, se o valor escrito
 * for outro, quanto é a mais (fica adiantado) ou a menos (as horas ficam pagas por menos).
 */
const Time_Owed_Hint = ({ side, owed, amount, currencyCode, fallback }: Time_Owed_Hint_Props) => {
  const { t, i18n } = useTranslation();
  const { formatMaybeIn } = useCurrencyFormat();
  if (!owed) return <span className="Field_Hint">{fallback}</span>;
  if (owed.seconds <= 0) return <span className="Field_Hint">{t(`timeTracking.owedNone_${side}`)}</span>;

  const hours = new Intl.NumberFormat(localeOf(i18n.language), { maximumFractionDigits: 2 }).format(
    owed.seconds / 3600,
  );
  const diff = amount === null || Number.isNaN(amount) ? 0 : amount - owed.amount;
  return (
    <>
      <span className="Field_Hint">
        {t(`timeTracking.owed_${side}`, { amount: formatMaybeIn(owed.amount, currencyCode), hours })}
      </span>
      {Math.abs(diff) >= CENT && (
        <span className="Field_Hint Field_Hint_Error" role="status">
          {t(diff > 0 ? `timeTracking.owedOver_${side}` : `timeTracking.owedUnder_${side}`, {
            diff: formatMaybeIn(Math.abs(diff), currencyCode),
          })}
        </span>
      )}
    </>
  );
};

export default Time_Owed_Hint;
