import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useCompanySupplierOptions } from '../../../../Hooks/Companies/useCompanyOptions';
import { useCompanyBankAccounts } from '../../../../Hooks/Companies/useCompanyBankAccounts';
import { SOFTWARE_PAYMENT_CATEGORIES, useSoftwareList } from '../../../../Hooks/Companies/useSoftware';
import {
  RECURRING_STATUSES,
  recurringApi,
  type Recurring_Payload,
  type Recurring_Payment,
  type Recurring_Status,
} from '../../../../Hooks/Companies/useRecurringPayments';
import { localToday } from '../../../../utils/dates';

// De quantos em quantos meses se paga (mensal, trimestral, semestral, anual)
const INTERVALS = [1, 2, 3, 6, 12] as const;

interface Recurring_Form_Popover_Props {
  companyId: string;
  companyCurrencyId: string;
  recurring: Recurring_Payment | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Criar ou mudar um pagamento recorrente (uma renda, uma subscrição, uma avença): o nome, o tipo,
 * o fornecedor, o valor e a moeda, a conta, de quantos em quantos meses e em que dia, o início e
 * o fim, e o software a que pertence. Nada se paga sozinho: os períodos aparecem nos Próximos
 * pagamentos e registam-se lá.
 */
const Recurring_Form_Popover = ({
  companyId,
  companyCurrencyId,
  recurring,
  onClose,
  onSaved,
}: Recurring_Form_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const { currencies } = useCurrency();
  const { suppliers } = useCompanySupplierOptions(companyId);
  const { bankAccounts } = useCompanyBankAccounts(companyId);
  const { data: software } = useSoftwareList(companyId);

  const [name, setName] = useState(recurring?.name ?? '');
  const [paymentType, setPaymentType] = useState<'pay' | 'receive'>(recurring?.paymentType ?? 'pay');
  const [supplierId, setSupplierId] = useState(recurring?.supplierId ?? '');
  const [amount, setAmount] = useState(recurring ? String(recurring.amount) : '');
  const [currencyId, setCurrencyId] = useState(recurring?.currencyId ?? companyCurrencyId);
  const [accountId, setAccountId] = useState(
    (recurring?.paymentType === 'receive' ? recurring.toBankAccountId : recurring?.fromBankAccountId) ?? '',
  );
  const [intervalMonths, setIntervalMonths] = useState(String(recurring?.intervalMonths ?? 1));
  const [dayOfMonth, setDayOfMonth] = useState(String(recurring?.dayOfMonth ?? 1));
  const [startDate, setStartDate] = useState(recurring?.startDate.slice(0, 10) ?? localToday());
  const [endDate, setEndDate] = useState(recurring?.endDate?.slice(0, 10) ?? '');
  const [status, setStatus] = useState<Recurring_Status>(recurring?.status ?? 'active');
  const [softwareId, setSoftwareId] = useState(recurring?.softwareId ?? '');
  const [softwareCategory, setSoftwareCategory] = useState(recurring?.softwareCategory ?? '');
  const [notes, setNotes] = useState(recurring?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const value = Number(amount.replace(',', '.'));
  const day = Number(dayOfMonth);
  const valid = name.trim() !== '' && value > 0 && day >= 1 && day <= 31 && Boolean(startDate);
  const accounts = bankAccounts.filter(
    (account) =>
      (account.status === 'active' || account.id === accountId) &&
      (account.currencyId === currencyId || account.currencyId === companyCurrencyId),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || saving) return;
    const payload: Recurring_Payload = {
      name: name.trim(),
      paymentType,
      supplierId: supplierId || null,
      amount: value,
      currencyId,
      fromBankAccountId: paymentType === 'pay' ? accountId || null : null,
      toBankAccountId: paymentType === 'receive' ? accountId || null : null,
      intervalMonths: Number(intervalMonths),
      dayOfMonth: day,
      startDate,
      endDate: endDate || null,
      status,
      softwareId: softwareId || null,
      softwareCategory: softwareId ? softwareCategory || null : null,
      notes: notes.trim() || null,
    };
    setSaving(true);
    try {
      if (recurring) await recurringApi.update(companyId, recurring.id, payload);
      else await recurringApi.create(companyId, payload);
      setAlert({
        open: true,
        message: t(recurring ? 'invoices.recurring.saved' : 'invoices.recurring.created'),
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
            {t(recurring ? 'invoices.recurring.editTitle' : 'invoices.recurring.newTitle')}
          </span>
          <span className="Popover_Subtitle">{t('invoices.recurring.formSubtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body">
        <div className="Form_Field">
          <label htmlFor="recurring-name">{t('invoices.recurring.name')} *</label>
          <Global_Input
            id="recurring-name"
            value={name}
            maxLength={120}
            placeholder={t('invoices.recurring.namePlaceholder')}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-type">{t('invoices.recurring.type')} *</label>
          <Global_Dropdown
            id="recurring-type"
            value={paymentType}
            onChange={(next) => setPaymentType(next as 'pay' | 'receive')}
            options={[
              { value: 'pay', label: t('invoices.recurring.type_pay') },
              { value: 'receive', label: t('invoices.recurring.type_receive') },
            ]}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-supplier">{t('invoices.supplier')}</label>
          <Global_Dropdown
            id="recurring-supplier"
            value={supplierId}
            searchable
            onChange={(next) => setSupplierId(String(next))}
            options={[
              { value: '', label: t('invoices.recurring.noSupplier') },
              ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name })),
            ]}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-account">{t('invoices.recurring.account')}</label>
          <Global_Dropdown
            id="recurring-account"
            value={accountId}
            onChange={(next) => setAccountId(String(next))}
            options={[
              { value: '', label: t('invoices.recurring.noAccount') },
              ...accounts.map((account) => ({ value: account.id, label: account.name })),
            ]}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-amount">{t('invoices.recurring.amount')} *</label>
          <Global_Input
            id="recurring-amount"
            value={amount}
            inputMode="decimal"
            placeholder="0.00"
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-currency">{t('invoices.currency')}</label>
          <Global_Dropdown
            id="recurring-currency"
            value={currencyId}
            searchable
            onChange={(next) => setCurrencyId(String(next))}
            options={currencies.map((currency) => ({
              value: currency.id,
              label: `${currency.shortCode} · ${currency.name}`,
            }))}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-interval">{t('invoices.recurring.interval')} *</label>
          <Global_Dropdown
            id="recurring-interval"
            value={intervalMonths}
            onChange={(next) => setIntervalMonths(String(next))}
            options={INTERVALS.map((months) => ({
              value: String(months),
              label: t('invoices.recurring.everyMonths', { count: months }),
            }))}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-day">{t('invoices.recurring.day')} *</label>
          <Global_Input
            id="recurring-day"
            type="number"
            min={1}
            max={31}
            value={dayOfMonth}
            onChange={(event) => setDayOfMonth(event.target.value)}
          />
          <span className="Field_Hint">{t('invoices.recurring.dayHint')}</span>
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-start">{t('invoices.recurring.start')} *</label>
          <Global_Input
            id="recurring-start"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-end">{t('invoices.recurring.end')}</label>
          <Global_Input
            id="recurring-end"
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-status">{t('invoices.status')}</label>
          <Global_Dropdown
            id="recurring-status"
            value={status}
            onChange={(next) => setStatus(next as Recurring_Status)}
            options={RECURRING_STATUSES.map((value) => ({ value, label: t(`invoices.recurring.status_${value}`) }))}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-software">{t('invoices.recurring.software')}</label>
          <Global_Dropdown
            id="recurring-software"
            value={softwareId}
            searchable
            onChange={(next) => setSoftwareId(String(next))}
            options={[
              { value: '', label: t('invoices.recurring.noSoftware') },
              ...(software ?? []).map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
        </div>
        {softwareId && (
          <div className="Form_Field">
            <label htmlFor="recurring-software-category">{t('invoices.recurring.softwareCategory')}</label>
            <Global_Dropdown
              id="recurring-software-category"
              value={softwareCategory}
              onChange={(next) => setSoftwareCategory(String(next))}
              options={[
                { value: '', label: '—' },
                ...SOFTWARE_PAYMENT_CATEGORIES.map((value) => ({ value, label: t(`software.category_${value}`) })),
              ]}
            />
          </div>
        )}
        <div className="Form_Field Full_Width">
          <label htmlFor="recurring-notes">{t('invoices.notes')}</label>
          <textarea
            id="recurring-notes"
            className="Form_Textarea"
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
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

export default Recurring_Form_Popover;
