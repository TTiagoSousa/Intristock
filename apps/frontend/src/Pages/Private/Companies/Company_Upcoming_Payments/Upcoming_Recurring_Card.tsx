import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import http from '../../../../Service/httpService';
import { End_Points } from '../../../../Service/endPoints';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import type { CompanyBankAccount } from '../../../../Hooks/Companies/useCompanyBankAccounts';
import { useRecurringDue, type Recurring_Due } from '../../../../Hooks/Companies/useRecurringPayments';
import { localeOf } from '../../../../utils/locale';
import Record_Recurring_Payment_Popover, { type Recurring_Payment_Input } from './Record_Recurring_Payment_Popover';

interface Upcoming_Recurring_Card_Props {
  company: { id: string; slug: string; currencyId: string };
  months: number;
  bankAccounts: CompanyBankAccount[];
}

/**
 * Os pagamentos recorrentes que vencem (os em atraso e os dos próximos meses), nos Próximos
 * pagamentos. «Registar» grava o pagamento ligado ao recorrente e ao período, e ele sai da
 * lista; um período que já tem um rascunho mostra-o em vez de se registar outra vez.
 */
const Upcoming_Recurring_Card = ({ company, months, bankAccounts }: Upcoming_Recurring_Card_Props) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { can } = useCompany();
  const { setAlert } = useAlert();
  const { formatIn } = useCurrencyFormat();
  const { data, error, reload } = useRecurringDue(company.id, months);
  const [recording, setRecording] = useState<Recurring_Due | null>(null);
  const [saving, setSaving] = useState(false);

  const locale = localeOf(i18n.language);
  const date = (value: string) =>
    new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  const periodLabel = (period: string) =>
    new Date(`${period.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString(locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });

  const record = async (due: Recurring_Due, input: Recurring_Payment_Input) => {
    setSaving(true);
    try {
      await http.post(End_Points.Company_Payments_Endpoint(company.id), {
        paymentType: due.paymentType,
        partyType: due.supplier ? 'supplier' : 'shareholder',
        ...(due.supplier ? { supplierId: due.supplier.id } : {}),
        recurringId: due.recurringId,
        recurringPeriod: due.period,
        currencyId: due.currency.id,
        amount: input.amount,
        paymentDate: input.paymentDate,
        ...(due.paymentType === 'receive'
          ? { toBankAccountId: input.bankAccountId }
          : { fromBankAccountId: input.bankAccountId }),
        ...(due.softwareId
          ? { softwareId: due.softwareId, ...(due.softwareCategory ? { softwareCategory: due.softwareCategory } : {}) }
          : {}),
        ...(input.description ? { description: input.description } : {}),
      });
      setAlert({ open: true, message: t('upcomingPayments.recorded'), type: 'success' });
      setRecording(null);
      reload();
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="Card Upcoming_Card">
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('invoices.recurring.upcomingTitle')}</span>
          <span className="Card_Subtitle">{t('invoices.recurring.upcomingSubtitle')}</span>
        </div>
      </div>

      <div className="Upcoming_Body">
        {error ? (
          <span className="Upcoming_Message Bad">{error}</span>
        ) : !data ? (
          <span className="Upcoming_Message">{t('common.loading')}</span>
        ) : data.length === 0 ? (
          <div className="Empty_State">
            <span className="Empty_State_Title">{t('invoices.recurring.upcomingEmpty')}</span>
            <span className="Empty_State_Text">{t('invoices.recurring.upcomingEmptyHint')}</span>
          </div>
        ) : (
          <div className="Table_Wrap">
            <table className="Table">
              <thead>
                <tr>
                  <th>{t('upcomingPayments.date')}</th>
                  <th>{t('invoices.recurring.name')}</th>
                  <th>{t('invoices.supplier')}</th>
                  <th className="Right">{t('invoices.recurring.amount')}</th>
                  <th className="Col_Actions" />
                </tr>
              </thead>
              <tbody>
                {data.map((due) => (
                  <tr key={`${due.recurringId}|${due.period}`}>
                    <td className="Num">
                      {date(due.date)}
                      {due.overdue && <span className="Pill Bad Upcoming_Pill">{t('upcomingPayments.overdue')}</span>}
                    </td>
                    <td>
                      {due.name}
                      <div className="Upcoming_Sub">
                        {t(`invoices.recurring.type_${due.paymentType}`)} · {periodLabel(due.period)}
                      </div>
                    </td>
                    <td>{due.supplier?.name ?? '—'}</td>
                    <td className="Right Num">{formatIn(due.amount, due.currency)}</td>
                    <td className="Right">
                      {due.draftPaymentId ? (
                        <button
                          type="button"
                          className="Pill Gold"
                          title={t('invoices.recurring.draftHint')}
                          onClick={() => navigate(`/Companies/${company.slug}/compras/pagamentos`)}
                        >
                          {t('invoices.recurring.draft')}
                        </button>
                      ) : (
                        can('payments.create') && (
                          <button type="button" className="Upcoming_Record" onClick={() => setRecording(due)}>
                            {t('upcomingPayments.record')}
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {recording && (
        <Record_Recurring_Payment_Popover
          due={recording}
          label={periodLabel(recording.period)}
          bankAccounts={bankAccounts}
          companyCurrencyId={company.currencyId}
          saving={saving}
          onClose={() => setRecording(null)}
          onConfirm={(input) => record(recording, input)}
        />
      )}
    </div>
  );
};

export default Upcoming_Recurring_Card;
