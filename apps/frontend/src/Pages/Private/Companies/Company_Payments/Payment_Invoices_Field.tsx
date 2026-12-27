import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { useOpenInvoices } from '../../../../Hooks/Companies/useCompanyInvoices';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import '../Company_Invoices/Company_Invoices.scss';

interface Payment_Invoices_Field_Props {
  companyId: string;
  supplierId: string;
  paymentType: string;
  // O valor de cada fatura escolhida (escrito à mão), pelo id dela
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}

/**
 * «Liquida faturas» no formulário de um pagamento: as faturas em aberto do fornecedor escolhido
 * (as a pagar num pagamento, as a receber num recebimento). Escolher uma propõe o que falta dela;
 * o valor está na moeda da fatura.
 */
const Payment_Invoices_Field = ({
  companyId,
  supplierId,
  paymentType,
  value,
  onChange,
}: Payment_Invoices_Field_Props) => {
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const direction = paymentType === 'pay' ? 'payable' : paymentType === 'receive' ? 'receivable' : null;
  const { data } = useOpenInvoices(companyId, supplierId, direction);
  const invoices = data?.items ?? [];
  if (invoices.length === 0) return null;

  const toggle = (id: string, outstanding: number) => {
    const next = { ...value };
    if (id in next) delete next[id];
    else next[id] = String(outstanding);
    onChange(next);
  };

  return (
    <div className="Form_Field Full_Width">
      <span className="Eyebrow">{t('invoices.settleTitle')}</span>
      <div className="Payment_Invoices">
        {invoices.map((invoice) => {
          const checked = invoice.id in value;
          return (
            <div key={invoice.id} className="Payment_Invoice_Row">
              <input
                type="checkbox"
                id={`payment-invoice-${invoice.id}`}
                checked={checked}
                onChange={() => toggle(invoice.id, invoice.outstanding)}
              />
              <label htmlFor={`payment-invoice-${invoice.id}`}>
                {invoice.number}
                <span className="Payment_Invoice_Meta">
                  {' · '}
                  {t('invoices.outstandingValue', { amount: formatIn(invoice.outstanding, invoice.currency) })}
                  {invoice.dueDate
                    ? ` · ${t('invoices.dueOn', { date: formatDateOnly(invoice.dueDate, locale) })}`
                    : ''}
                </span>
              </label>
              {checked ? (
                <Global_Input
                  ariaLabel={t('invoices.settleAmount', { number: invoice.number })}
                  value={value[invoice.id]}
                  inputMode="decimal"
                  onChange={(event) => onChange({ ...value, [invoice.id]: event.target.value })}
                />
              ) : (
                <span />
              )}
            </div>
          );
        })}
      </div>
      <span className="Field_Hint">{t('invoices.settleHint')}</span>
    </div>
  );
};

export default Payment_Invoices_Field;
