import { useState } from 'react';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { budgetApi, useCompanyBudgets, type Company_Budget } from '../../../../Hooks/Companies/useCompanyBudgets';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import * as Icon from '../../../../Imports/icons';
import Budget_Form_Popover from './Budget_Form_Popover';
import '../Company_Invoices/Company_Invoices.scss';
import './Company_Budgets.scss';

/**
 * Os orçamentos da empresa: quanto se pode gastar (ou se espera receber) num período, de tudo ou
 * de um fornecedor, grupo ou software, contra o que já se pagou (na moeda da empresa). A barra
 * fica amarela a partir de 80% e vermelha acima dos 100%.
 */
const Company_Budgets = () => {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const { setAlert } = useAlert();
  const { company, can, loading: loadingCompany } = useCompany();
  const { formatIn } = useCurrencyFormat();
  const { data, error, reload } = useCompanyBudgets(company?.id);
  const [editing, setEditing] = useState<Company_Budget | 'new' | null>(null);
  const [removing, setRemoving] = useState<Company_Budget | null>(null);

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
  const money = (value: number) => formatIn(value, company.currency);
  const items = data ?? [];
  const over = items.filter((budget) => budget.state === 'over').length;
  const warning = items.filter((budget) => budget.state === 'warning').length;

  const remove = async () => {
    if (!removing) return;
    try {
      await budgetApi.remove(company.id, removing.id);
      setAlert({ open: true, message: t('invoices.budgets.deleted'), type: 'success' });
      setRemoving(null);
      reload();
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
    }
  };

  return (
    <div className="Company_Invoices">
      {items.length > 0 && (
        <div className="Grid Auto_190">
          <div className="Card Tile Wave_Tile Accent">
            <span className="Eyebrow">{t('invoices.budgets.cardCount')}</span>
            <span className="Tile_Value">{items.length}</span>
            <span className="Tile_Foot">{t('invoices.budgets.cardCountFoot')}</span>
          </div>
          <div className={`Card Tile Wave_Tile ${warning > 0 ? 'Warn' : 'Gold'}`}>
            <span className="Eyebrow">{t('invoices.budgets.cardWarning')}</span>
            <span className="Tile_Value">{warning}</span>
            <span className="Tile_Foot">{t('invoices.budgets.cardWarningFoot')}</span>
          </div>
          <div className={`Card Tile Wave_Tile ${over > 0 ? 'Down' : 'Up'}`}>
            <span className="Eyebrow">{t('invoices.budgets.cardOver')}</span>
            <span className="Tile_Value">{over}</span>
            <span className="Tile_Foot">{t('invoices.budgets.cardOverFoot')}</span>
          </div>
        </div>
      )}

      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('invoices.budgets.title')}</span>
            <span className="Card_Subtitle">
              {t('invoices.budgets.subtitle', { currency: company.currency.shortCode })}
            </span>
          </div>
          <div className="Card_Header_Action">
            {canManage && <Simple_Button text={t('invoices.budgets.add')} onClick={() => setEditing('new')} />}
          </div>
        </div>

        {error ? (
          <span className="Empty_Message">{error}</span>
        ) : !data ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : items.length === 0 ? (
          <div className="Card_Body">
            <div className="Empty_State">
              <span className="Empty_State_Title">{t('invoices.budgets.empty')}</span>
              <span className="Empty_State_Text">{t('invoices.budgets.emptyHint')}</span>
            </div>
          </div>
        ) : (
          <div className="Page_Table_Scroll">
            <table className="Page_Table">
              <thead>
                <tr>
                  <th>{t('invoices.budgets.name')}</th>
                  <th>{t('invoices.budgets.scope')}</th>
                  <th>{t('invoices.budgets.period')}</th>
                  <th className="Right">{t('invoices.budgets.budget')}</th>
                  <th className="Right">{t('invoices.budgets.actual')}</th>
                  <th className="Right">{t('invoices.budgets.remaining')}</th>
                  <th>{t('invoices.budgets.used')}</th>
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {items.map((budget) => (
                  <tr
                    key={budget.id}
                    className={canManage ? 'Clickable' : undefined}
                    tabIndex={canManage ? 0 : undefined}
                    onKeyDown={canManage ? activateOnKey : undefined}
                    onClick={canManage ? () => setEditing(budget) : undefined}
                  >
                    <td>
                      {budget.name}
                      <span className="Invoice_Sub">{t(`invoices.budgets.type_${budget.paymentType}`)}</span>
                    </td>
                    <td>
                      {t(`invoices.budgets.scope_${budget.scope}`)}
                      {budget.target && <span className="Invoice_Sub">{budget.target.name}</span>}
                    </td>
                    <td className="Numeric Left">
                      {formatDateOnly(budget.periodStart, locale)} – {formatDateOnly(budget.periodEnd, locale)}
                    </td>
                    <td className="Numeric">{money(budget.amount)}</td>
                    <td className="Numeric">
                      {money(budget.actual)}
                      <span className="Invoice_Sub">
                        {t('invoices.budgets.payments', { count: budget.paymentCount })}
                      </span>
                    </td>
                    <td className="Numeric">{money(budget.remaining)}</td>
                    <td>
                      <div className="Budget_Progress">
                        <div
                          className="Budget_Bar"
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(budget.usedPct)}
                        >
                          <div
                            className={`Budget_Bar_Fill ${budget.state}`}
                            style={{ width: `${Math.min(100, Math.max(0, budget.usedPct))}%` }}
                          />
                        </div>
                        <span className={`Budget_Pct ${budget.state}`}>
                          {t(`invoices.budgets.state_${budget.state}`, { pct: Math.round(budget.usedPct) })}
                        </span>
                      </div>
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
                            setRemoving(budget);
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
        <Budget_Form_Popover
          companyId={company.id}
          currencyCode={company.currency.shortCode}
          budget={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}

      {removing && (
        <Confirm_Popover
          title={t('invoices.budgets.deleteTitle')}
          subtitle={removing.name}
          message={t('invoices.budgets.deleteMessage')}
          confirmText={t('common.delete')}
          onClose={() => setRemoving(null)}
          onConfirm={remove}
        />
      )}
    </div>
  );
};

export default Company_Budgets;
