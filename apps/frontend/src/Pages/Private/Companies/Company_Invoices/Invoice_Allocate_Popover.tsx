import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { End_Points } from '../../../../Service/endPoints';
import { useCompanyResource } from '../../../../Hooks/Companies/useCompanyResource';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import type { CompanyPayment } from '../../../../Hooks/Companies/useCompanyPayments';
import type { Company_Invoice_Detail } from '../../../../Hooks/Companies/useCompanyInvoices';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import { parseAmount } from './invoiceMath';

interface Invoice_Allocate_Popover_Props {
  companyId: string;
  companyCurrencyId: string;
  invoice: Company_Invoice_Detail;
  saving: boolean;
  onClose: () => void;
  onConfirm: (paymentId: string, amount: number) => void;
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Liga um pagamento já gravado a esta fatura («Adicionar pagamento»): os concluídos do mesmo
 * fornecedor e do tipo da fatura (a pagar → pagamentos, a receber → recebimentos), na moeda dela
 * ou, se ela estiver na moeda da empresa, em qualquer moeda (o valor dele à taxa que guardou). O
 * valor proposto é o que falta, até ao que o pagamento tem.
 */
const Invoice_Allocate_Popover = ({
  companyId,
  companyCurrencyId,
  invoice,
  saving,
  onClose,
  onConfirm,
}: Invoice_Allocate_Popover_Props) => {
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const { data, loading } = useCompanyResource<{ items: CompanyPayment[]; total: number }>(
    invoice.supplierId ? End_Points.Company_Payments_Endpoint(companyId) : null,
    {
      supplierId: invoice.supplierId,
      paymentType: invoice.direction === 'payable' ? 'pay' : 'receive',
      status: 'completed',
      take: 50,
    },
  );
  const already = new Set(invoice.payments.map((allocation) => allocation.payment.id));
  // O que o pagamento vale na moeda da fatura (ou nada, se não se pode ligar)
  const inInvoiceCurrency = (payment: CompanyPayment) =>
    payment.currencyId === invoice.currencyId
      ? Number(payment.amount)
      : invoice.currencyId === companyCurrencyId
        ? round(Number(payment.amount) * Number(payment.exchangeRate))
        : null;
  const payments = (data?.items ?? []).filter(
    (payment) => !already.has(payment.id) && inInvoiceCurrency(payment) !== null,
  );

  const [paymentId, setPaymentId] = useState('');
  const [amount, setAmount] = useState('');
  const value = parseAmount(amount);
  const valid = Boolean(paymentId) && value > 0;

  const choose = (id: string) => {
    setPaymentId(id);
    const payment = payments.find((option) => option.id === id);
    const worth = payment ? inInvoiceCurrency(payment) : null;
    if (worth !== null) setAmount(String(round(Math.min(worth, invoice.outstanding))));
  };

  return (
    <Popover_Shell
      onClose={onClose}
      as="form"
      className="Narrow"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onConfirm(paymentId, value);
      }}
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('invoices.allocateTitle')}</span>
          <span className="Popover_Subtitle">
            {invoice.number} ·{' '}
            {t('invoices.outstandingValue', { amount: formatIn(invoice.outstanding, invoice.currency) })}
          </span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        <div className="Form_Field">
          <label htmlFor="invoice-allocate-payment">{t('invoices.allocatePayment')} *</label>
          <Global_Dropdown
            id="invoice-allocate-payment"
            value={paymentId}
            searchable
            onChange={(next) => choose(String(next))}
            placeholder={loading ? t('common.loading') : t('invoices.allocateNoPayments')}
            options={payments.map((payment) => ({
              value: payment.id,
              label: `${formatDateOnly(payment.paymentDate, locale)} · ${formatIn(Number(payment.amount), payment.currency)}${
                payment.reference ? ` · ${payment.reference}` : ''
              }`,
            }))}
          />
          <span className="Field_Hint">{t('invoices.allocateHint')}</span>
        </div>
        <div className="Form_Field">
          <label htmlFor="invoice-allocate-amount">
            {t('invoices.allocateAmount', { currency: invoice.currency.shortCode })} *
          </label>
          <Global_Input
            id="invoice-allocate-amount"
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('invoices.allocateConfirm')} disabled={saving || !valid} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Invoice_Allocate_Popover;
