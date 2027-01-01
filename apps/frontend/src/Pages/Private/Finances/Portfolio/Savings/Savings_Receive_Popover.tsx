import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../../Components/Popover_Shell/Popover_Shell';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../../Components/Inputs/Global_Input/Global_Input';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import { useCurrencyFormat } from '../../../../../Hooks/useCurrencyFormat';
import { amountInput, localToday, parseAmount } from '../../../../../Hooks/Finances/portfolioInput';
import type { Portfolio_Currency } from '../../../../../Hooks/Finances/usePersonalPortfolio';
import { savingsApi, type Savings_Period } from '../../../../../Hooks/Finances/usePersonalSavings';
import { formatDay, localeOf } from '../../Earnings/earningsLabels';
import '../Portfolio.scss';

const round2 = (value: number) => Math.round(value * 100) / 100;

interface Savings_Receive_Popover_Props {
  portfolioId: string;
  period: Savings_Period;
  // A retenção das regras da conta (28% por omissão): a proposta parte dela
  taxPct: number;
  currency: Portfolio_Currency;
  onClose: () => void;
}

/**
 * «Recebi» num pagamento de juros: a proposta é o que o motor calculou (ou o que já se confirmou), e muda-se o bruto
 * (a taxa pode ter mudado), o dia, a retenção (ligada ou não, e o valor) e as despesas do recebimento.
 */
const Savings_Receive_Popover = ({ portfolioId, period, taxPct, currency, onClose }: Savings_Receive_Popover_Props) => {
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const source = period.recorded ?? period.computed;
  const [initial] = useState(() => ({
    gross: amountInput(source.gross),
    withTax: period.recorded ? period.recorded.tax > 0 : taxPct > 0,
    tax: amountInput(source.tax || round2((source.gross * taxPct) / 100)),
    fee: period.recorded?.fee ? amountInput(period.recorded.fee) : '',
    // Um pagamento ainda à frente (não acontece) fica no dia de hoje
    date: period.date > localToday() ? localToday() : period.date,
  }));
  const [gross, setGross] = useState(initial.gross);
  const [withTax, setWithTax] = useState(initial.withTax);
  const [tax, setTax] = useState(initial.tax);
  // Enquanto não se mexe na retenção, ela acompanha o bruto
  const [taxTouched, setTaxTouched] = useState(Boolean(period.recorded));
  const [fee, setFee] = useState(initial.fee);
  const [date, setDate] = useState(initial.date);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const grossValue = parseAmount(gross);
  const taxValue = withTax ? parseAmount(tax) : 0;
  const feeValue = fee.trim() ? parseAmount(fee) : 0;
  const net =
    grossValue !== null && taxValue !== null && feeValue !== null ? round2(grossValue - taxValue - feeValue) : null;
  const valid =
    grossValue !== null &&
    grossValue >= 0 &&
    taxValue !== null &&
    feeValue !== null &&
    net !== null &&
    net >= 0 &&
    !!date;
  const dirty =
    gross.trim() !== initial.gross ||
    withTax !== initial.withTax ||
    tax.trim() !== initial.tax ||
    fee.trim() !== initial.fee ||
    date !== initial.date;

  const changeGross = (value: string) => {
    setGross(value);
    const parsed = parseAmount(value);
    if (!taxTouched && parsed !== null) setTax(amountInput(round2((parsed * taxPct) / 100)));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || busy || !period.periodId) return;
    setBusy(true);
    setError(null);
    try {
      await savingsApi.confirmPeriod(portfolioId, period.periodId, {
        gross: grossValue!,
        tax: taxValue!,
        fee: feeValue!,
        date,
      });
      onClose();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <Popover_Shell
      onClose={onClose}
      className="Narrow"
      as="form"
      onSubmit={submit}
      dirty={busy || dirty}
      confirmDiscard
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('savings.receiveTitle')}</span>
          <span className="Popover_Subtitle">
            {period.startDate
              ? t('savings.periodRange', {
                  from: formatDay(period.startDate, locale),
                  to: formatDay(period.date, locale),
                })
              : formatDay(period.date, locale)}
          </span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>
      <div className="Popover_Body Single_Column">
        <span className="Field_Hint">
          {t('savings.receiveHint', { amount: formatIn(period.computed.gross, currency) })}
        </span>
        <div className="Form_Field">
          <label htmlFor="savings-receive-date">{t('savings.receiveDate')} *</label>
          <Global_Input id="savings-receive-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="Form_Field">
          <label htmlFor="savings-receive-gross">{t('savings.receiveGross')} *</label>
          <Global_Input
            id="savings-receive-gross"
            inputMode="decimal"
            value={gross}
            onChange={(e) => changeGross(e.target.value)}
          />
        </div>
        <label className="Savings_Check">
          <input type="checkbox" checked={withTax} onChange={(e) => setWithTax(e.target.checked)} />
          <span>{t('savings.receiveWithTax', { pct: taxPct })}</span>
        </label>
        {withTax && (
          <div className="Form_Field">
            <label htmlFor="savings-receive-tax">{t('savings.receiveTax')}</label>
            <Global_Input
              id="savings-receive-tax"
              inputMode="decimal"
              value={tax}
              onChange={(e) => {
                setTax(e.target.value);
                setTaxTouched(true);
              }}
            />
          </div>
        )}
        <div className="Form_Field">
          <label htmlFor="savings-receive-fee">{t('savings.receiveFee')}</label>
          <Global_Input
            id="savings-receive-fee"
            inputMode="decimal"
            value={fee}
            placeholder="0"
            onChange={(e) => setFee(e.target.value)}
          />
          <span className="Field_Hint">{t('savings.receiveFeeHint')}</span>
        </div>
        <div className="Savings_Receive_Net">
          <span>{t('savings.receiveNet')}</span>
          <span className="Num">{net !== null ? formatIn(net, currency) : '—'}</span>
        </div>
        {net !== null && net < 0 && <span className="Field_Hint Portfolio_Error">{t('savings.receiveNegative')}</span>}
        {error && <span className="Field_Hint Portfolio_Error">{error}</span>}
      </div>
      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} variant="Ghost" onClick={onClose} disabled={busy} />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('savings.receiveSave')} disabled={busy || !valid} />
        </div>
      </div>
    </Popover_Shell>,
    document.body,
  );
};

export default Savings_Receive_Popover;
