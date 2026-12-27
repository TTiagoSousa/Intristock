import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  useCompanySupplierGroupOptions,
  useCompanySupplierOptions,
} from '../../../../Hooks/Companies/useCompanyOptions';
import { useSoftwareList } from '../../../../Hooks/Companies/useSoftware';
import {
  BUDGET_SCOPES,
  budgetApi,
  type Budget_Payload,
  type Budget_Scope,
  type Company_Budget,
} from '../../../../Hooks/Companies/useCompanyBudgets';
import { localMonth } from '../../../../utils/dates';

interface Budget_Form_Popover_Props {
  companyId: string;
  currencyCode: string;
  budget: Company_Budget | null;
  onClose: () => void;
  onSaved: () => void;
}

// O último dia de um mês YYYY-MM
const monthEnd = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(year, value, 0)).getUTCDate()).padStart(2, '0')}`;
};

/**
 * Criar ou mudar um orçamento: o nome, o que conta (os pagamentos ou os recebimentos de tudo, de
 * um fornecedor, de um grupo ou de um software), o período e o valor na moeda da empresa.
 */
const Budget_Form_Popover = ({ companyId, currencyCode, budget, onClose, onSaved }: Budget_Form_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const { suppliers } = useCompanySupplierOptions(companyId);
  const { groups } = useCompanySupplierGroupOptions(companyId);
  const { data: software } = useSoftwareList(companyId);
  const thisMonth = localMonth();

  const [name, setName] = useState(budget?.name ?? '');
  const [paymentType, setPaymentType] = useState<'pay' | 'receive'>(budget?.paymentType ?? 'pay');
  const [scope, setScope] = useState<Budget_Scope>(budget?.scope ?? 'all');
  const [targetId, setTargetId] = useState(budget?.supplierId ?? budget?.supplierGroupId ?? budget?.softwareId ?? '');
  const [periodStart, setPeriodStart] = useState(budget?.periodStart.slice(0, 10) ?? `${thisMonth}-01`);
  const [periodEnd, setPeriodEnd] = useState(budget?.periodEnd.slice(0, 10) ?? monthEnd(thisMonth));
  const [amount, setAmount] = useState(budget ? String(budget.amount) : '');
  const [saving, setSaving] = useState(false);

  const value = Number(amount.replace(',', '.'));
  const needsTarget = scope !== 'all';
  const valid =
    name.trim() !== '' &&
    value > 0 &&
    Boolean(periodStart) &&
    Boolean(periodEnd) &&
    periodEnd >= periodStart &&
    (!needsTarget || Boolean(targetId));

  const targets =
    scope === 'supplier'
      ? suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))
      : scope === 'supplier_group'
        ? groups.map((group) => ({ value: group.id, label: group.name }))
        : (software ?? []).map((item) => ({ value: item.id, label: item.name }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || saving) return;
    const payload: Budget_Payload = {
      name: name.trim(),
      paymentType,
      scope,
      periodStart,
      periodEnd,
      amount: value,
      supplierId: scope === 'supplier' ? targetId : null,
      supplierGroupId: scope === 'supplier_group' ? targetId : null,
      softwareId: scope === 'software' ? targetId : null,
    };
    setSaving(true);
    try {
      if (budget) await budgetApi.update(companyId, budget.id, payload);
      else await budgetApi.create(companyId, payload);
      setAlert({
        open: true,
        message: t(budget ? 'invoices.budgets.saved' : 'invoices.budgets.created'),
        type: 'success',
      });
      onSaved();
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover_Shell onClose={onClose} as="form" onSubmit={submit} confirmDiscard>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">
            {t(budget ? 'invoices.budgets.editTitle' : 'invoices.budgets.newTitle')}
          </span>
          <span className="Popover_Subtitle">{t('invoices.budgets.formSubtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body">
        <div className="Form_Field Full_Width">
          <label htmlFor="budget-name">{t('invoices.budgets.name')} *</label>
          <Global_Input
            id="budget-name"
            value={name}
            maxLength={120}
            placeholder={t('invoices.budgets.namePlaceholder')}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="budget-type">{t('invoices.budgets.type')} *</label>
          <Global_Dropdown
            id="budget-type"
            value={paymentType}
            onChange={(next) => setPaymentType(next as 'pay' | 'receive')}
            options={[
              { value: 'pay', label: t('invoices.budgets.type_pay') },
              { value: 'receive', label: t('invoices.budgets.type_receive') },
            ]}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="budget-scope">{t('invoices.budgets.scope')} *</label>
          <Global_Dropdown
            id="budget-scope"
            value={scope}
            onChange={(next) => {
              setScope(next as Budget_Scope);
              setTargetId('');
            }}
            options={BUDGET_SCOPES.map((value) => ({ value, label: t(`invoices.budgets.scope_${value}`) }))}
          />
        </div>
        {needsTarget && (
          <div className="Form_Field Full_Width">
            <label htmlFor="budget-target">{t(`invoices.budgets.scope_${scope}`)} *</label>
            <Global_Dropdown
              id="budget-target"
              value={targetId}
              searchable
              placeholder={t('invoices.budgets.targetPlaceholder')}
              onChange={(next) => setTargetId(String(next))}
              options={targets}
            />
          </div>
        )}
        <div className="Form_Field">
          <label htmlFor="budget-start">{t('invoices.budgets.periodStart')} *</label>
          <Global_Input
            id="budget-start"
            type="date"
            value={periodStart}
            onChange={(event) => setPeriodStart(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="budget-end">{t('invoices.budgets.periodEnd')} *</label>
          <Global_Input
            id="budget-end"
            type="date"
            value={periodEnd}
            onChange={(event) => setPeriodEnd(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="budget-amount">{t('invoices.budgets.amount', { currency: currencyCode })} *</label>
          <Global_Input
            id="budget-amount"
            value={amount}
            inputMode="decimal"
            placeholder="0.00"
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('common.save')} disabled={saving || !valid} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Budget_Form_Popover;
