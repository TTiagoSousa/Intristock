import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import type { CompanyBankAccount } from '../../../../Hooks/Companies/useCompanyBankAccounts';
import type { Recurring_Due } from '../../../../Hooks/Companies/useRecurringPayments';

export interface Recurring_Payment_Input {
  paymentDate: string;
  bankAccountId: string;
  amount: number;
  description: string;
}

interface Record_Recurring_Payment_Popover_Props {
  due: Recurring_Due;
  label: string;
  bankAccounts: CompanyBankAccount[];
  companyCurrencyId: string;
  saving: boolean;
  onClose: () => void;
  onConfirm: (input: Recurring_Payment_Input) => void;
}

/**
 * Registar um período de um pagamento recorrente: a data, a conta (de onde sai num pagamento,
 * para onde entra num recebimento) e o valor (o do recorrente vem proposto). Só servem as contas
 * na moeda dele ou na da empresa.
 */
const Record_Recurring_Payment_Popover = ({
  due,
  label,
  bankAccounts,
  companyCurrencyId,
  saving,
  onClose,
  onConfirm,
}: Record_Recurring_Payment_Popover_Props) => {
  const { t } = useTranslation();
  const accounts = bankAccounts.filter(
    (account) =>
      account.status === 'active' &&
      (account.currencyId === due.currency.id || account.currencyId === companyCurrencyId),
  );
  const preferred = due.paymentType === 'receive' ? due.toBankAccountId : due.fromBankAccountId;
  const [paymentDate, setPaymentDate] = useState(due.date.slice(0, 10));
  const [accountId, setAccountId] = useState(
    accounts.find((account) => account.id === preferred)?.id ?? accounts[0]?.id ?? '',
  );
  const [amount, setAmount] = useState(String(due.amount));
  const [description, setDescription] = useState(`${due.name} · ${label}`);

  const value = Number(amount.replace(',', '.'));
  const valid = Boolean(paymentDate) && Boolean(accountId) && value > 0;

  return (
    <Popover_Shell
      onClose={onClose}
      as="form"
      className="Narrow"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onConfirm({ paymentDate, bankAccountId: accountId, amount: value, description: description.trim() });
      }}
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('invoices.recurring.recordTitle')}</span>
          <span className="Popover_Subtitle">
            {due.name} · {label}
          </span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        <div className="Form_Field">
          <label htmlFor="recurring-record-date">{t('upcomingPayments.paymentDate')} *</label>
          <Global_Input
            id="recurring-record-date"
            type="date"
            value={paymentDate}
            onChange={(event) => setPaymentDate(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-record-account">{t('upcomingPayments.account')} *</label>
          <Global_Dropdown
            id="recurring-record-account"
            value={accountId}
            onChange={(next) => setAccountId(String(next))}
            placeholder={t('upcomingPayments.noAccounts')}
            options={accounts.map((account) => ({ value: account.id, label: account.name }))}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-record-amount">
            {t('upcomingPayments.amount', { currency: due.currency.shortCode })} *
          </label>
          <Global_Input
            id="recurring-record-amount"
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="recurring-record-description">{t('upcomingPayments.description')}</label>
          <Global_Input
            id="recurring-record-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('upcomingPayments.record')} disabled={saving || !valid} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Record_Recurring_Payment_Popover;
