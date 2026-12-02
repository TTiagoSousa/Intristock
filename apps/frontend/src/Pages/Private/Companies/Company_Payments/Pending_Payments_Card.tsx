import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import {
  formatDuration,
  useTimeClients,
  useTimePeople,
  useTimePending,
  type Pending_Payable,
  type Pending_Receivable,
} from '../../../../Hooks/Companies/useTimeTracking';
import Time_Settle_Popover from '../Company_Time_Tracking/Time_Settle_Popover';
import Time_Payout_Popover from '../Company_Time_Tracking/Time_Payout_Popover';
import { localeOf } from '../../../../utils/locale';

interface Pending_Payments_Card_Props {
  companyId: string;
  // Um pagamento novo gravou-se: a lista dos pagamentos recarrega
  onRecorded: () => void;
}

/**
 * Os pagamentos pendentes do banco de horas, por cima da lista dos pagamentos. Por receber: o que
 * cada cliente deve, um por mês nos que pagam ao mês e um com todas as horas nos que pagam pelas
 * horas. Por pagar: as horas de cada mês que a empresa ainda não pagou a cada pessoa. «Recebido» e
 * «Pagar» gravam o pagamento (que entra na lista) e tiram as horas pagas do pendente: pagar duas
 * semanas deixa o resto do mês por pagar.
 */
const Pending_Payments_Card = ({ companyId, onRecorded }: Pending_Payments_Card_Props) => {
  const { t, i18n } = useTranslation();
  const { can } = useCompany();
  const { formatMaybeIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const canManage = can('timesheet.manage');
  const { data, reload } = useTimePending(can('timesheet.view') ? companyId : undefined);
  const { data: clients, reload: reloadClients } = useTimeClients(canManage ? companyId : undefined);
  const { data: people } = useTimePeople(canManage ? companyId : undefined);
  const [receiving, setReceiving] = useState<Pending_Receivable | null>(null);
  const [paying, setPaying] = useState<Pending_Payable | null>(null);

  if (!data || (data.receivables.length === 0 && data.payables.length === 0)) return null;

  const monthName = (period: string) =>
    new Date(`${period}-01T00:00:00Z`).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const day = (value: string) =>
    new Date(`${value}T00:00:00Z`).toLocaleDateString(locale, { day: '2-digit', month: 'short', timeZone: 'UTC' });
  const periodOf = (row: { period: string | null; from: string; to: string }) =>
    row.period ? monthName(row.period) : t('pendingPayments.hoursRange', { from: day(row.from), to: day(row.to) });
  const done = () => {
    setReceiving(null);
    setPaying(null);
    reload();
    reloadClients();
    onRecorded();
  };

  const section = (
    title: string,
    rows: (Pending_Receivable | Pending_Payable)[],
    nameOf: (row: Pending_Receivable | Pending_Payable) => string,
    action: (row: Pending_Receivable | Pending_Payable) => void,
    actionText: string,
  ) =>
    rows.length > 0 && (
      <div className="Pending_Section">
        <span className="Pending_Section_Title">{title}</span>
        <div className="Table_Wrap">
          <table className="Table">
            <thead>
              <tr>
                <th>{t('pendingPayments.who')}</th>
                <th>{t('pendingPayments.period')}</th>
                <th className="Right">{t('timeTracking.hours')}</th>
                <th className="Right">{t('pendingPayments.amount')}</th>
                {canManage && <th className="Col_Actions" />}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${'clientId' in row ? row.clientId : row.personId}|${row.period ?? ''}`}>
                  <td>{nameOf(row)}</td>
                  <td className="Pending_Capital">{periodOf(row)}</td>
                  <td className="Right Num">{formatDuration(row.seconds)}</td>
                  <td className="Right Num">
                    {formatMaybeIn(row.netAmount, row.currency?.shortCode ?? '')}
                    {row.withholdingPct ? (
                      <div className="Pending_Sub">{t('upcomingPayments.withholding', { pct: row.withholdingPct })}</div>
                    ) : null}
                  </td>
                  {canManage && (
                    <td className="Right">
                      <button type="button" className="Pending_Action" onClick={() => action(row)}>
                        {actionText}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );

  const receivableTotal = data.receivables.reduce((sum, row) => sum + row.netAmount, 0);
  const payableTotal = data.payables.reduce((sum, row) => sum + row.netAmount, 0);
  const code = data.receivables[0]?.currency?.shortCode ?? data.payables[0]?.currency?.shortCode ?? '';

  return (
    <div className="Payments_Card Pending_Card">
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('pendingPayments.title')}</span>
          <span className="Card_Subtitle">
            {t('pendingPayments.subtitle', {
              receive: formatMaybeIn(receivableTotal, code),
              pay: formatMaybeIn(payableTotal, code),
            })}
          </span>
        </div>
      </div>
      <div className="Payments_Body">
        {section(
          t('pendingPayments.receivables'),
          data.receivables,
          (row) => (row as Pending_Receivable).clientName,
          (row) => setReceiving(row as Pending_Receivable),
          t('pendingPayments.received'),
        )}
        {section(
          t('pendingPayments.payables'),
          data.payables,
          (row) => (row as Pending_Payable).personName,
          (row) => setPaying(row as Pending_Payable),
          t('pendingPayments.pay'),
        )}
      </div>

      {receiving && clients && people && (
        <Time_Settle_Popover
          companyId={companyId}
          clients={clients}
          people={people}
          currencyCode={receiving.currency?.shortCode ?? ''}
          initial={
            receiving.period
              ? { clientId: receiving.clientId, month: receiving.period }
              : { clientId: receiving.clientId, from: receiving.from, to: receiving.to }
          }
          onClose={() => setReceiving(null)}
          onDone={done}
        />
      )}
      {paying && people && (
        <Time_Payout_Popover
          companyId={companyId}
          people={people}
          currencyCode={paying.currency?.shortCode ?? ''}
          initial={{ personId: paying.personId, month: paying.period }}
          onClose={() => setPaying(null)}
          onDone={done}
        />
      )}
    </div>
  );
};

export default Pending_Payments_Card;
