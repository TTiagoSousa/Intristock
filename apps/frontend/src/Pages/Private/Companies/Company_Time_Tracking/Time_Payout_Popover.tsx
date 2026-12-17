import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { useCompanyBankAccounts } from '../../../../Hooks/Companies/useCompanyBankAccounts';
import { localToday } from '../../../../utils/dates';
import { useTimeOwed } from '../../../../Hooks/Companies/useTimeOwed';
import Time_Owed_Hint from './Time_Owed_Hint';
import {
  timeTrackingApi,
  useTimeConnections,
  type Payout_Input,
  type Time_Person,
} from '../../../../Hooks/Companies/useTimeTracking';

interface Time_Payout_Popover_Props {
  companyId: string;
  people: Time_Person[];
  currencyCode: string;
  // O que já vem escolhido (a pessoa e o mês do pendente, o valor)
  initial: { personId?: string; month?: string; amount?: number };
  onClose: () => void;
  onDone: () => void;
}

type Mode = 'month' | 'range' | 'amount';
const MODES: Mode[] = ['month', 'range', 'amount'];

const parseNumber = (value: string) => {
  const text = value.trim().replace(',', '.');
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 ? number : NaN;
};

// O primeiro e o último dia de um mês (YYYY-MM)
const monthRange = (month: string) => {
  const [year, index] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
};

/**
 * A empresa pagou a quem fez as horas: as horas por pagar de um mês, de umas datas, ou só um valor
 * («saíram 200 € para a Ana»: pagam-se as horas mais antigas até esse valor). Grava-se sempre nos
 * Pagamentos da empresa (ao membro, com ou sem conta na app, ou ao sócio se for o dono), da conta
 * escolhida. Uma pessoa do solidtime sem membro nem dono ligado não se paga aqui.
 */
const Time_Payout_Popover = ({ companyId, people, currencyCode, initial, onClose, onDone }: Time_Payout_Popover_Props) => {
  const { t } = useTranslation();
  const groupId = useId();
  const { setAlert } = useAlert();
  const { formatMaybeIn } = useCurrencyFormat();
  const { company } = useCompany();
  const { bankAccounts } = useCompanyBankAccounts(companyId);
  const { data: connections } = useTimeConnections(companyId);
  const [personId, setPersonId] = useState(initial.personId ?? people[0]?.id ?? '');
  const [mode, setMode] = useState<Mode>(initial.amount !== undefined && !initial.month ? 'amount' : 'month');
  const [month, setMonth] = useState(initial.month ?? localToday().slice(0, 7));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState(initial.amount !== undefined ? String(initial.amount) : '');
  // A retenção por omissão é a da pessoa (muda ao escolher outra)
  const withholdingOf = (id: string) => {
    const pct = people.find((row) => row.id === id)?.payWithholdingPct;
    return pct === null || pct === undefined ? '' : String(pct);
  };
  const [withholding, setWithholding] = useState(() => withholdingOf(initial.personId ?? people[0]?.id ?? ''));
  const [paidAt, setPaidAt] = useState(localToday());
  const [account, setAccount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const person = people.find((row) => row.id === personId) ?? null;
  const linked = Boolean(person && (person.member || person.owner));

  const amountValue = parseNumber(amount);
  const withholdingValue = parseNumber(withholding);
  const range = mode === 'month' ? (month ? monthRange(month) : { from: '', to: '' }) : { from, to };
  // O pagamento fica na moeda da ligação da pessoa: a conta tem de estar nela ou na da empresa
  const paymentCurrencyId = connections?.find((row) => row.id === person?.connectionId)?.currency.id;
  const accounts = bankAccounts.filter(
    (row) =>
      row.status === 'active' &&
      (!paymentCurrencyId || row.currencyId === paymentCurrencyId || row.currencyId === company?.currencyId),
  );
  const chosenAccount = accounts.some((row) => row.id === account) ? account : (accounts[0]?.id ?? '');
  // O que falta pagar à pessoa no período (por valor não há período)
  const owed = useTimeOwed(
    companyId,
    mode === 'amount' ? null : { side: 'person', personId, from: range.from, to: range.to },
  );
  const net =
    amountValue !== null && !Number.isNaN(amountValue) ? amountValue * (1 - (withholdingValue || 0) / 100) : null;
  const invalid =
    !person ||
    !linked ||
    !paidAt ||
    !chosenAccount ||
    Number.isNaN(amountValue) ||
    Number.isNaN(withholdingValue) ||
    (withholdingValue !== null && withholdingValue > 100) ||
    (mode === 'amount' ? !amountValue : !range.from || !range.to || range.from > range.to);

  const close = () => {
    if (!saving) onClose();
  };

  const submit = async () => {
    if (invalid || saving || !person) return;
    const body: Payout_Input = {
      personId: person.id,
      paidAt,
      ...(mode === 'amount' ? {} : { fromDate: range.from, toDate: range.to }),
      ...(amountValue !== null ? { amount: amountValue } : {}),
      withholdingPct: withholdingValue,
      fromBankAccountId: chosenAccount,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    setSaving(true);
    try {
      await timeTrackingApi.payout(companyId, body);
      setAlert({ open: true, type: 'success', message: t('timeTracking.payoutDone') });
      onDone();
    } catch (reason) {
      setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover_Shell onClose={close} className="Narrow">
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('timeTracking.payoutTitle')}</span>
          <span className="Popover_Subtitle">{t('timeTracking.payoutSubtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={close} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        {people.length === 0 ? (
          <span className="Field_Hint">{t('timeTracking.peopleEmpty')}</span>
        ) : (
          <>
            <div className="Form_Field">
              <label htmlFor="payout-person">{t('timeTracking.person')}</label>
              <Global_Dropdown
                id="payout-person"
                value={personId}
                onChange={(value) => {
                  setPersonId(String(value));
                  setWithholding(withholdingOf(String(value)));
                }}
                options={people.map((row) => ({ value: row.id, label: row.name }))}
              />
              {!linked && <span className="Field_Hint">{t('timeTracking.payoutNeedsMember')}</span>}
            </div>

            <div className="Form_Field">
              <label id={`${groupId}-payoutMode`}>{t('timeTracking.settleMode')}</label>
              <div className="Tabs" role="group" aria-labelledby={`${groupId}-payoutMode`}>
                {MODES.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={mode === option ? 'Active' : ''}
                    aria-pressed={mode === option}
                    onClick={() => setMode(option)}
                  >
                    {t(`timeTracking.payoutMode_${option}`)}
                  </button>
                ))}
              </div>
              <span className="Field_Hint">{t(`timeTracking.payoutModeHint_${mode}`)}</span>
            </div>

            {mode === 'month' && (
              <div className="Form_Field">
                <label htmlFor="payout-month">{t('timeTracking.settleMonth')}</label>
                <Global_Input id="payout-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
              </div>
            )}
            {mode === 'range' && (
              <>
                <div className="Form_Field">
                  <label htmlFor="payout-from">{t('timeTracking.settleFrom')}</label>
                  <Global_Input id="payout-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
                </div>
                <div className="Form_Field">
                  <label htmlFor="payout-to">{t('timeTracking.settleTo')}</label>
                  <Global_Input id="payout-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
                </div>
              </>
            )}

            <div className="Form_Field">
              <label htmlFor="payout-amount">
                {t(mode === 'amount' ? 'timeTracking.settleAmount' : 'timeTracking.settleAmountOptional', {
                  currency: currencyCode,
                })}
              </label>
              <Global_Input
                id="payout-amount"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder={mode !== 'amount' && owed && owed.seconds > 0 ? String(owed.amount) : undefined}
              />
              {mode === 'amount' ? (
                <span className="Field_Hint">{t('timeTracking.payoutAmountHint')}</span>
              ) : (
                <Time_Owed_Hint
                  side="person"
                  owed={owed}
                  amount={amountValue}
                  currencyCode={currencyCode}
                  fallback={t('timeTracking.payoutAmountHint')}
                />
              )}
            </div>

            <div className="Form_Field">
              <label htmlFor="payout-withholding">{t('timeTracking.withholding')}</label>
              <Global_Input id="payout-withholding" value={withholding} onChange={(event) => setWithholding(event.target.value)} />
              {net !== null && (
                <span className="Field_Hint">{t('timeTracking.settleNet', { amount: formatMaybeIn(net, currencyCode) })}</span>
              )}
            </div>

            <div className="Form_Field">
              <label htmlFor="payout-paid-at">{t('timeTracking.settlePaidAt')}</label>
              <Global_Input id="payout-paid-at" type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} />
            </div>

            <div className="Form_Field">
              <label htmlFor="payout-account">{t('timeTracking.payoutAccount')}</label>
              <Global_Dropdown
                id="payout-account"
                value={chosenAccount}
                onChange={(value) => setAccount(String(value))}
                options={accounts.map((row) => ({ value: row.id, label: row.name }))}
              />
              <span className="Field_Hint">
                {accounts.length === 0 ? t('timeTracking.noCompanyAccountsRequired') : t('timeTracking.payoutAccountHint')}
              </span>
            </div>

            <div className="Form_Field">
              <label htmlFor="payout-note">{t('timeTracking.settleNote')}</label>
              <Global_Input id="payout-note" value={note} onChange={(event) => setNote(event.target.value)} />
            </div>
          </>
        )}
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={close} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button text={t('timeTracking.payWorker')} onClick={submit} disabled={invalid || saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Time_Payout_Popover;
