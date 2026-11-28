import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../../Components/Popover_Shell/Popover_Shell';
import Confirm_Popover from '../../../../../Components/Confirm_Popover/Confirm_Popover';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import http from '../../../../../Service/httpService';
import { End_Points } from '../../../../../Service/endPoints';
import { brokerAllocationApi } from '../../../../../Hooks/Finances/useBrokerAllocations';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import { amountInput, parseAmount } from '../../../../../Hooks/Finances/portfolioInput';
import type { Personal_Portfolio, Portfolio_Transaction } from '../../../../../Hooks/Finances/usePersonalPortfolio';
import { isEditableCash, savingsApi } from '../../../../../Hooks/Finances/usePersonalSavings';
import { Edit, Sliders, Trash } from '../../../../../Imports/icons';
import { instantOf } from '../transactionTime';
import '../Portfolio.scss';

// A linha principal de um período da conta poupança: apagá-la apaga o período (não volta)
const MAIN_ROLES = ['savings_gross', 'savings_contribution', 'savings_maturity'];

const pad = (value: number) => String(value).padStart(2, '0');
const localTime = (iso: string | null) => {
  if (!iso) return '';
  const at = new Date(iso);
  return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
};

/**
 * Gravada pela conta poupança (automática, corrigida à mão, ou a penalização de um levantamento), ou importada de uma
 * corretora e posta à mão noutro portefólio.
 */
export const Savings_Badge = ({ tx }: { tx: Portfolio_Transaction }) => {
  const { t } = useTranslation();
  if (tx.connectionId && tx.allocationPinned) return <span className="Pill Savings_Badge">{t('portfolio.txPinned')}</span>;
  if (!tx.savingsPeriod) return null;
  if (tx.externalType === 'savings_penalty') return <span className="Pill Warn Savings_Badge">{t('savings.txPenalty')}</span>;
  return tx.savingsPeriod.status === 'edited' ? (
    <span className="Pill Warn Savings_Badge">{t('savings.txEdited')}</span>
  ) : (
    <span className="Pill Savings_Badge">{t('savings.txAuto')}</span>
  );
};

/** Corrigir o valor, o dia, a hora ou as notas de uma transação de dinheiro. */
const Edit_Popover = ({ tx, onClose }: { tx: Portfolio_Transaction; onClose: () => void }) => {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(amountInput(Number(tx.amount)));
  const [date, setDate] = useState(tx.date.slice(0, 10));
  const [time, setTime] = useState(localTime(tx.externalAt));
  const [notes, setNotes] = useState(tx.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const value = parseAmount(amount);
  const valid = value !== null && value > 0 && !!date;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await savingsApi.updateTransaction(tx.portfolioId, tx.id, { amount: value!, date, at: instantOf(date, time), notes: notes.trim() || null });
      onClose();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <Popover_Shell onClose={onClose} className="Narrow" as="form" onSubmit={submit} dirty={busy}>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('savings.editTransaction')}</span>
          <span className="Popover_Subtitle">{t(`portfolio.kind_${tx.kind}`)}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>
      <div className="Popover_Body Single_Column">
        {tx.savingsPeriod && <span className="Field_Hint">{t('savings.editGeneratedHint')}</span>}
        <div className="Form_Field">
          <label htmlFor="cash-edit-amount">{t('portfolio.amount')} *</label>
          <Global_Input id="cash-edit-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="Form_Field">
          <label htmlFor="cash-edit-date">{t('portfolio.dateTime')} *</label>
          <div className="Portfolio_When">
            <Global_Input id="cash-edit-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <label htmlFor="cash-edit-time" className="Portfolio_Hidden_Label">{t('portfolio.time')}</label>
            <Global_Input id="cash-edit-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
        <div className="Form_Field">
          <label htmlFor="cash-edit-notes">{t('portfolio.notes')}</label>
          <Global_Input id="cash-edit-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error && <span className="Field_Hint Portfolio_Error">{error}</span>}
      </div>
      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} variant="Ghost" onClick={onClose} disabled={busy} />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('common.save')} disabled={busy || !valid} />
        </div>
      </div>
    </Popover_Shell>,
    document.body,
  );
};

// O valor do seletor para «volta às escolhas do ativo e da moeda»
const AUTOMATIC = 'auto';

/**
 * Para que portefólio vai uma linha importada de uma corretora: um manual (fica escolhida à mão) ou de volta às
 * escolhas da ligação. Uma compra ou venda leva o dinheiro dela.
 */
const Move_Popover = ({ tx, onClose }: { tx: Portfolio_Transaction; onClose: () => void }) => {
  const { t } = useTranslation();
  const [portfolios, setPortfolios] = useState<Personal_Portfolio[] | null>(null);
  const [target, setTarget] = useState<string>(tx.allocationPinned ? tx.portfolioId : AUTOMATIC);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    http
      .get<Personal_Portfolio[]>(End_Points.Personal_Portfolios_Endpoint())
      .then(({ data }) => !cancelled && setPortfolios(data.filter((portfolio) => portfolio.source === 'manual')))
      .catch((reason) => !cancelled && setError(getErrorMessage(reason)));
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !tx.connectionId) return;
    setBusy(true);
    setError(null);
    try {
      await brokerAllocationApi.moveTransaction(tx.connectionId, tx.id, target === AUTOMATIC ? null : target);
      onClose();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <Popover_Shell onClose={onClose} className="Narrow" as="form" onSubmit={submit} dirty={busy}>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('portfolio.moveTitle')}</span>
          <span className="Popover_Subtitle">
            {t(`portfolio.kind_${tx.kind}`)} · {tx.asset.name}
          </span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>
      <div className="Popover_Body Single_Column">
        <span className="Field_Hint">{t('portfolio.moveHint')}</span>
        <div className="Form_Field">
          <label htmlFor="move-portfolio">{t('portfolio.moveTo')}</label>
          <Global_Dropdown
            id="move-portfolio"
            value={target}
            disabled={!portfolios}
            onChange={(value) => setTarget(String(value))}
            options={[
              { value: AUTOMATIC, label: t('portfolio.moveAutomatic') },
              ...(portfolios ?? []).map((portfolio) => ({ value: portfolio.id, label: portfolio.name })),
            ]}
          />
        </div>
        {portfolios?.length === 0 && <span className="Field_Hint">{t('portfolio.allocationNoPortfolios')}</span>}
        {error && <span className="Field_Hint Portfolio_Error">{error}</span>}
      </div>
      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} variant="Ghost" onClick={onClose} disabled={busy} />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('portfolio.moveSave')} disabled={busy || !portfolios} />
        </div>
      </div>
    </Popover_Shell>,
    document.body,
  );
};

/**
 * Os botões de uma transação numa célula da tabela: corrigir e apagar as de dinheiro de um portefólio manual (das que
 * a conta poupança gravou, a pergunta diz o que acontece ao período) e mudar de portefólio as que vêm de uma corretora.
 */
export const Cash_Transaction_Actions = ({ tx, source }: { tx: Portfolio_Transaction; source?: string }) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'edit' | 'delete' | 'move' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (tx.connectionId)
    return (
      <td className="Right Savings_Actions" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
        <button type="button" className="Row_Action" aria-label={t('portfolio.moveTitle')} title={t('portfolio.moveTitle')} onClick={() => setMode('move')}>
          <Sliders />
        </button>
        {mode === 'move' && <Move_Popover tx={tx} onClose={() => setMode(null)} />}
      </td>
    );
  if (!isEditableCash(tx, source)) return <td />;

  const deleteMessage = !tx.savingsPeriod
    ? t('savings.deleteMessage')
    : tx.externalType === 'savings_penalty'
      ? t('savings.deletePenaltyMessage')
      : MAIN_ROLES.includes(tx.externalType ?? '')
        ? t('savings.deleteMainMessage')
        : t('savings.deletePartMessage');

  return (
    <td className="Right Savings_Actions" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      <button type="button" className="Row_Action" aria-label={t('common.edit')} title={t('common.edit')} onClick={() => setMode('edit')}>
        <Edit />
      </button>
      <button type="button" className="Row_Action Danger" aria-label={t('common.delete')} title={t('common.delete')} onClick={() => setMode('delete')}>
        <Trash />
      </button>
      {mode === 'edit' && <Edit_Popover tx={tx} onClose={() => setMode(null)} />}
      {mode === 'delete' && (
        <Confirm_Popover
          title={t('savings.deleteTitle')}
          message={deleteMessage}
          confirmText={t('common.delete')}
          busy={busy}
          error={error}
          onClose={() => setMode(null)}
          onConfirm={async () => {
            setBusy(true);
            setError(null);
            try {
              await savingsApi.deleteTransaction(tx.portfolioId, tx.id);
              setMode(null);
            } catch (reason) {
              setError(getErrorMessage(reason));
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </td>
  );
};
