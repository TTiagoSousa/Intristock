import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  recurringApi,
  useRecurringPayments,
  type Recurring_Payment,
  type Recurring_Status,
} from '../../../../Hooks/Companies/useRecurringPayments';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import * as Icon from '../../../../Imports/icons';
import Recurring_Form_Popover from './Recurring_Form_Popover';
import '../Company_Invoices/Company_Invoices.scss';

const STATUS_TONE: Record<Recurring_Status, string> = { active: 'Ok', paused: 'Warn', ended: 'Gold' };

/**
 * Os pagamentos que se repetem (rendas, subscrições, avenças): cada um com o valor, de quantos
 * em quantos meses, o próximo por pagar e quantos já se pagaram. Os períodos aparecem nos
 * Próximos pagamentos, onde se registam.
 */
const Company_Recurring_Payments = () => {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { setAlert } = useAlert();
  const { company, can, loading: loadingCompany } = useCompany();
  const { formatIn } = useCurrencyFormat();
  const { data, error, reload } = useRecurringPayments(company?.id);
  const [editing, setEditing] = useState<Recurring_Payment | 'new' | null>(null);
  const [removing, setRemoving] = useState<Recurring_Payment | null>(null);

  useBreadcrumbSegmentLabel(slug, company?.name);

  if (loadingCompany || !company) {
    return (
      <div className="Company_Invoices">
        <span className="Empty_Message">{loadingCompany ? t('common.loading') : t('companies.notFound')}</span>
      </div>
    );
  }

  const locale = localeOf(i18n.language);
  const canManage = can('budgets.manage');
  const items = data ?? [];
  const canSeeUpcoming = can('payments.view') || can('salaries.view') || can('budgets.view');

  const remove = async () => {
    if (!removing) return;
    try {
      await recurringApi.remove(company.id, removing.id);
      setAlert({ open: true, message: t('invoices.recurring.deleted'), type: 'success' });
      setRemoving(null);
      reload();
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
    }
  };

  return (
    <div className="Company_Invoices">
      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('invoices.recurring.title')}</span>
            <span className="Card_Subtitle">{t('invoices.recurring.subtitle')}</span>
          </div>
          <div className="Card_Header_Action">
            {canSeeUpcoming && (
              <Simple_Button
                text={t('invoices.recurring.toUpcoming')}
                variant="Ghost"
                onClick={() => navigate(`/Companies/${company.slug}/compras/proximos-pagamentos`)}
              />
            )}
            {canManage && <Simple_Button text={t('invoices.recurring.add')} onClick={() => setEditing('new')} />}
          </div>
        </div>

        {error ? (
          <span className="Empty_Message">{error}</span>
        ) : !data ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : items.length === 0 ? (
          <div className="Card_Body">
            <div className="Empty_State">
              <span className="Empty_State_Title">{t('invoices.recurring.empty')}</span>
              <span className="Empty_State_Text">{t('invoices.recurring.emptyHint')}</span>
            </div>
          </div>
        ) : (
          <div className="Page_Table_Scroll">
            <table className="Page_Table">
              <thead>
                <tr>
                  <th>{t('invoices.recurring.name')}</th>
                  <th>{t('invoices.supplier')}</th>
                  <th className="Right">{t('invoices.recurring.amount')}</th>
                  <th>{t('invoices.recurring.interval')}</th>
                  <th>{t('invoices.recurring.next')}</th>
                  <th className="Right">{t('invoices.recurring.paidCount')}</th>
                  <th>{t('invoices.status')}</th>
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {items.map((recurring) => (
                  <tr
                    key={recurring.id}
                    className={canManage ? 'Clickable' : undefined}
                    tabIndex={canManage ? 0 : undefined}
                    onKeyDown={canManage ? activateOnKey : undefined}
                    onClick={canManage ? () => setEditing(recurring) : undefined}
                  >
                    <td>
                      {recurring.name}
                      <span className="Invoice_Sub">{t(`invoices.recurring.type_${recurring.paymentType}`)}</span>
                    </td>
                    <td>{recurring.supplier?.name ?? '—'}</td>
                    <td className="Numeric">{formatIn(recurring.amount, recurring.currency)}</td>
                    <td>
                      {t('invoices.recurring.everyMonths', { count: recurring.intervalMonths })}
                      <span className="Invoice_Sub">
                        {t('invoices.recurring.onDay', { day: recurring.dayOfMonth })}
                      </span>
                    </td>
                    <td className="Numeric Left">
                      {recurring.nextDate ? formatDateOnly(recurring.nextDate, locale) : '—'}
                    </td>
                    <td className="Numeric">{recurring.paidCount}</td>
                    <td>
                      <span className={`Pill ${STATUS_TONE[recurring.status]}`}>
                        {t(`invoices.recurring.status_${recurring.status}`)}
                      </span>
                    </td>
                    {canManage && (
                      <td className="Right">
                        <button
                          type="button"
                          className="Row_Action Danger"
                          title={t('common.delete')}
                          aria-label={t('common.delete')}
                          onClick={(event) => {
                            event.stopPropagation();
                            setRemoving(recurring);
                          }}
                        >
                          <Icon.Trash />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <Recurring_Form_Popover
          companyId={company.id}
          companyCurrencyId={company.currencyId}
          recurring={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}

      {removing && (
        <Confirm_Popover
          title={t('invoices.recurring.deleteTitle')}
          subtitle={removing.name}
          message={t('invoices.recurring.deleteMessage')}
          confirmText={t('common.delete')}
          onClose={() => setRemoving(null)}
          onConfirm={remove}
        />
      )}
    </div>
  );
};

export default Company_Recurring_Payments;
