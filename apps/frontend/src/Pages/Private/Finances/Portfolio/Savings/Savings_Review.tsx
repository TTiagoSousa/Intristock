import { useTranslation } from 'react-i18next';
import { useCurrencyFormat } from '../../../../../Hooks/useCurrencyFormat';
import type { Savings_Dry_Run } from '../../../../../Hooks/Finances/usePersonalSavings';
import { formatDay, localeOf } from '../../Earnings/earningsLabels';

/**
 * Antes de gravar as regras: o que muda nos períodos já gravados (o calculado antes e depois; os corrigidos e os
 * apagados à mão ficam como estão, muda só o calculado ao lado) e o resumo com as regras novas.
 */
const Savings_Review = ({ result, currency }: { result: Savings_Dry_Run; currency: { shortCode: string } | null }) => {
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const money = (value: number) => formatIn(value, currency);
  const net = (value: { gross: number; tax: number } | null) => (value ? money(value.gross - value.tax) : '—');
  const { summary, changes } = result;

  return (
    <div className="Savings_Review">
      <div className="Amount_Summary">
        <div className="Amount_Row">
          <span>{t('savings.balanceToday')}</span>
          <span>{money(summary.balance)}</span>
        </div>
        <div className="Amount_Row">
          <span>{t('savings.accrued')}</span>
          <span>{money(summary.accrued)}</span>
        </div>
        {summary.nextPayment && (
          <div className="Amount_Row">
            <span>{t('savings.nextPaymentOn', { date: formatDay(summary.nextPayment.date, locale) })}</span>
            <span>{money(summary.nextPayment.gross - summary.nextPayment.tax)}</span>
          </div>
        )}
        <div className="Amount_Row Total">
          <span>{t('savings.projectedUntil', { date: formatDay(summary.projected.until, locale) })}</span>
          <span>{money(summary.projected.net)}</span>
        </div>
      </div>

      {changes.length === 0 ? (
        <span className="Field_Hint">{t('savings.noChanges')}</span>
      ) : (
        <>
          <span className="Field_Hint">{t('savings.changesHint', { count: changes.length })}</span>
          <div className="Table_Wrap">
            <table className="Table">
              <thead>
                <tr>
                  <th>{t('portfolio.date')}</th>
                  <th>{t('savings.what')}</th>
                  <th className="Right">{t('savings.before')}</th>
                  <th className="Right">{t('savings.after')}</th>
                  <th>{t('savings.state')}</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((change) => (
                  <tr key={change.key}>
                    <td className="Num">{formatDay(change.date, locale)}</td>
                    <td>{t(`savings.event_${change.kind}`)}</td>
                    <td className="Right Num Portfolio_Muted">{net(change.before)}</td>
                    <td className="Right Num">{net(change.after)}</td>
                    <td className="Portfolio_Muted">
                      {change.after === null
                        ? t('savings.change_removed')
                        : change.status === 'new'
                          ? t('savings.change_new')
                          : change.status === 'auto'
                            ? t('savings.change_updated')
                            : t('savings.change_keptCorrected')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

export default Savings_Review;
