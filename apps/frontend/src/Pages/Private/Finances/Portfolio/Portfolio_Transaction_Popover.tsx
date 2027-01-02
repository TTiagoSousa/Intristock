import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import {
  PORTFOLIO_CHANGED_EVENT,
  AVAILABLE_ASSET_TYPES,
  CASH_TRANSACTION_KINDS,
  PORTFOLIO_ASSET_TYPES,
  usePortfolioTransaction,
  type Cash_Transaction_Kind,
  type Personal_Portfolio,
  type Portfolio_Asset_Type,
  type Position_Transaction_Body,
} from '../../../../Hooks/Finances/usePersonalPortfolio';
import Portfolio_Position_Form from './Portfolio_Position_Form';
import Goods_Form from './Goods/Goods_Form';
import { createGoods, type Create_Goods_Body } from '../../../../Hooks/Finances/usePortfolioGoods';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { localToday, parseAmount } from '../../../../Hooks/Finances/portfolioInput';
import './Portfolio.scss';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { instantOf } from './transactionTime';

interface Portfolio_Transaction_Popover_Props {
  onClose: () => void;
  // Aberto a partir de um portefólio (a página dele, o Resumo): já escolhido, começa no tipo de ativo
  initialPortfolioId?: string;
}

type Step = 'portfolio' | 'asset' | 'form';

// O dinheiro passivo: os tipos de uma transação e, à parte, passar dinheiro para outro portefólio
type Cash_Tab = Cash_Transaction_Kind | 'transfer';
const CASH_TABS: Cash_Tab[] = [...CASH_TRANSACTION_KINDS, 'transfer'];

const NONE = '';

/**
 * Adicionar uma transação, em três passos: o portefólio (um dos que há, ou um
 * novo só com o nome), o tipo de ativo e o formulário dele: o dinheiro passivo,
 * as compras e vendas de títulos (Yahoo) e de cripto (Binance, Coinbase) e as motas
 * (`Goods_Form`, com a pesquisa de preços). Os outros tipos aparecem como «Em breve».
 */
const Portfolio_Transaction_Popover = ({ onClose, initialPortfolioId }: Portfolio_Transaction_Popover_Props) => {
  const { t } = useTranslation();
  const { currencies, selectedCurrency } = useCurrency();
  const {
    portfolios: allPortfolios,
    bankAccounts,
    loading,
    saving,
    error,
    setError,
    createPortfolio,
    createCashTransaction,
    createCashTransfer,
    createPositionTransaction,
  } = usePortfolioTransaction();
  // Os de uma corretora são só de leitura: mantém-nos a ligação
  const portfolios = allPortfolios.filter((item) => item.source !== 'api');

  const [chosenStep, setStep] = useState<Step>(initialPortfolioId ? 'asset' : 'portfolio');
  const [chosenPortfolio, setPortfolio] = useState<Personal_Portfolio | null>(null);
  // O que veio de fora vale até se escolher outro; se não está na lista (um de uma corretora), escolhe-se
  const initial = initialPortfolioId ? (portfolios.find((item) => item.id === initialPortfolioId) ?? null) : null;
  const portfolio = chosenPortfolio ?? initial;
  const step: Step = !portfolio && initialPortfolioId && !loading ? 'portfolio' : chosenStep;
  // O formulário das compras e vendas ou das motas diz se já se mexeu nele
  const [formDirty, setFormDirty] = useState(false);
  const [assetType, setAssetType] = useState<Portfolio_Asset_Type | null>(null);
  const [newName, setNewName] = useState('');

  const [kind, setKind] = useState<Cash_Tab>('deposit');
  // Na transferência: para onde vai e se vai tudo o que há nesse dia
  const [toPortfolioId, setToPortfolioId] = useState(NONE);
  const [transferAll, setTransferAll] = useState(false);
  const [amount, setAmount] = useState('');
  // Sem escolha, a moeda é a do topo
  const [chosenCurrencyId, setCurrencyId] = useState('');
  const currencyId =
    chosenCurrencyId || (currencies.find((currency) => currency.shortCode === selectedCurrency) ?? currencies[0])?.id || '';
  const [date, setDate] = useState(localToday);
  const [time, setTime] = useState('');
  const [bankAccountId, setBankAccountId] = useState(NONE);
  const [notes, setNotes] = useState('');
  const [goodsSaving, setGoodsSaving] = useState(false);
  const [initialDate] = useState(date);

  const goTo = (next: Step) => {
    setError(null);
    setFormDirty(false);
    setStep(next);
  };

  const choosePortfolio = (chosen: Personal_Portfolio) => {
    setPortfolio(chosen);
    goTo('asset');
  };

  const submitNewPortfolio = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    const created = await createPortfolio(newName.trim());
    if (created) {
      setNewName('');
      choosePortfolio(created);
    }
  };

  const chooseAsset = (type: Portfolio_Asset_Type) => {
    setAssetType(type);
    goTo('form');
  };

  // Escrito à portuguesa ou à inglesa ("1.200,50", "1200.5"); inválido = nulo
  const value = parseAmount(amount);
  const accounts = bankAccounts.filter(
    (account) => (account.status === 'active' || account.id === bankAccountId) && account.currencyId === currencyId,
  );
  const transfer = kind === 'transfer';
  const targets = portfolios.filter((item) => item.id !== portfolio?.id);
  const amountOk = transfer && transferAll ? true : value !== null && value > 0;
  const valid = Boolean(portfolio) && amountOk && Boolean(currencyId) && Boolean(date) && (!transfer || Boolean(toPortfolioId));
  const cashDirty =
    kind !== 'deposit' ||
    Boolean(amount.trim() || notes.trim() || time || bankAccountId || chosenCurrencyId || toPortfolioId || transferAll) ||
    date !== initialDate;
  // Com alguma coisa escrita, o fundo não fecha e o Esc e o × perguntam antes de a deitar fora
  const dirty =
    step === 'portfolio'
      ? Boolean(newName.trim())
      : step === 'form'
        ? assetType === 'cash' || !assetType
          ? cashDirty
          : formDirty
        : false;

  const submitCash = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || !portfolio || saving) return;
    const saved =
      kind === 'transfer'
        ? await createCashTransfer(portfolio.id, {
            toPortfolioId,
            date,
            at: instantOf(date, time),
            all: transferAll,
            amount: transferAll || value === null ? undefined : value,
            currencyId,
            notes: notes.trim() || null,
          })
        : value !== null &&
          (await createCashTransaction(portfolio.id, {
            kind,
            date,
            at: instantOf(date, time),
            amount: value,
            currencyId,
            bankAccountId: bankAccountId || null,
            notes: notes.trim() || null,
          }));
    if (saved) {
      // O resumo, se estiver aberto, volta a pedir os números
      window.dispatchEvent(new Event(PORTFOLIO_CHANGED_EVENT));
      onClose();
    }
  };

  const submitPosition = async (body: Position_Transaction_Body) => {
    if (!portfolio) return;
    if (await createPositionTransaction(portfolio.id, body)) {
      window.dispatchEvent(new Event(PORTFOLIO_CHANGED_EVENT));
      onClose();
    }
  };

  const submitGoods = async (body: Create_Goods_Body) => {
    setGoodsSaving(true);
    setError(null);
    try {
      await createGoods(body);
      window.dispatchEvent(new Event(PORTFOLIO_CHANGED_EVENT));
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGoodsSaving(false);
    }
  };

  const subtitle =
    step === 'portfolio'
      ? t('portfolio.chooseSub')
      : [portfolio?.name, assetType && step === 'form' ? t(`portfolio.asset_${assetType}`) : null]
          .filter(Boolean)
          .join(' · ');

  const header = (
    <div className="Popover_Header">
      <div className="Popover_Header_Text">
        <span className="Popover_Title">
          {step === 'portfolio' ? t('portfolio.chooseTitle') : step === 'asset' ? t('portfolio.assetTitle') : t('portfolio.addTitle')}
        </span>
        <span className="Popover_Subtitle">{subtitle}</span>
      </div>
      <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
        ×
      </button>
    </div>
  );

  const errorLine = error && <span className="Field_Hint Portfolio_Error">{error}</span>;

  let content;
  if (step === 'portfolio') {
    content = (
      <div className="Popover_Card Narrow" onClick={(e) => e.stopPropagation()}>
        {header}
        <div className="Popover_Body Single_Column">
          {!loading && portfolios.length === 0 && <span className="Field_Hint">{t('portfolio.noPortfolios')}</span>}
          {portfolios.length > 0 && (
            <div className="Portfolio_Choices">
              {portfolios.map((item) => (
                <button key={item.id} type="button" className="Portfolio_Choice" onClick={() => choosePortfolio(item)}>
                  <span className="Portfolio_Choice_Name">{item.name}</span>
                  <span className="Portfolio_Choice_Meta Num">
                    {t('portfolio.transactionCount', { count: item.transactionCount })}
                  </span>
                </button>
              ))}
            </div>
          )}
          <form className="Portfolio_New" onSubmit={submitNewPortfolio}>
            <label htmlFor="portfolio-new-name">{t('portfolio.newPortfolio')}</label>
            <div className="Portfolio_New_Row">
              <Global_Input
                id="portfolio-new-name"
                value={newName}
                maxLength={80}
                placeholder={t('portfolio.newPortfolioPlaceholder')}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Simple_Button type="submit" text={t('portfolio.create')} disabled={saving || !newName.trim()} auto />
            </div>
          </form>
          {errorLine}
        </div>
      </div>
    );
  } else if (step === 'asset') {
    content = (
      <div className="Popover_Card Narrow" onClick={(e) => e.stopPropagation()}>
        {header}
        <div className="Popover_Body Single_Column">
          <div className="Portfolio_Assets">
            {PORTFOLIO_ASSET_TYPES.map((type) => {
              const available = AVAILABLE_ASSET_TYPES.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  className="Portfolio_Choice Portfolio_Asset"
                  disabled={!available}
                  onClick={() => chooseAsset(type)}
                >
                  <span className="Portfolio_Choice_Name">{t(`portfolio.asset_${type}`)}</span>
                  <span className="Portfolio_Choice_Meta">
                    {available ? t(`portfolio.assetHint_${type}`) : t('portfolio.soon')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="Popover_Footer">
          <div className="Form_Action">
            <Simple_Button text={t('portfolio.back')} onClick={() => goTo('portfolio')} variant="Ghost" />
          </div>
        </div>
      </div>
    );
  } else if (portfolio && assetType === 'motorcycle') {
    content = (
      <Goods_Form
        portfolio={portfolio}
        portfolios={portfolios}
        header={header}
        errorLine={errorLine}
        saving={goodsSaving}
        onBack={() => goTo('asset')}
        onDirtyChange={setFormDirty}
        onSubmit={(body) => void submitGoods(body)}
      />
    );
  } else if (portfolio && (assetType === 'securities' || assetType === 'crypto')) {
    content = (
      <Portfolio_Position_Form
        key={assetType}
        assetType={assetType}
        portfolio={portfolio}
        portfolios={portfolios}
        header={header}
        errorLine={errorLine}
        saving={saving}
        onBack={() => goTo('asset')}
        onDirtyChange={setFormDirty}
        onSubmit={submitPosition}
      />
    );
  } else {
    content = (
      <form className="Popover_Card Narrow" onClick={(e) => e.stopPropagation()} onSubmit={submitCash}>
        {header}
        <div className="Popover_Body Single_Column">
          <div className="Form_Field">
            <div className="Tabs">
              {CASH_TABS.map((option) => (
                <button key={option} type="button" className={kind === option ? 'Active' : ''} aria-pressed={kind === option} onClick={() => setKind(option)}>
                  {t(`portfolio.kind_${option}`)}
                </button>
              ))}
            </div>
            <span className="Field_Hint">{t(`portfolio.kindHint_${kind}`)}</span>
          </div>
          {transfer && (
            <div className="Form_Field">
              <label htmlFor="portfolio-transfer-to">{t('portfolio.transferTo')} *</label>
              <Global_Dropdown
                id="portfolio-transfer-to"
                value={toPortfolioId}
                onChange={(next) => setToPortfolioId(String(next))}
                options={[
                  { value: NONE, label: t('portfolio.transferChoose') },
                  ...targets.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
              {targets.length === 0 && <span className="Field_Hint">{t('portfolio.transferNoTarget')}</span>}
            </div>
          )}
          {transfer && (
            <div className="Form_Field">
              <label className="Savings_Check">
                <input type="checkbox" checked={transferAll} onChange={(e) => setTransferAll(e.target.checked)} />
                <span>{t('portfolio.transferAll')}</span>
              </label>
              <span className="Field_Hint">{t('portfolio.transferAllHint')}</span>
            </div>
          )}
          <div className="Portfolio_Pair">
            {!(transfer && transferAll) && (
              <div className="Form_Field">
                <label htmlFor="portfolio-amount">{t('portfolio.amount')} *</label>
                <Global_Input id="portfolio-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
            )}
            <div className="Form_Field">
              <label htmlFor="portfolio-currency">{t('portfolio.currency')} *</label>
              <Global_Dropdown
                id="portfolio-currency"
                value={currencyId}
                onChange={(next) => {
                  setCurrencyId(String(next));
                  setBankAccountId(NONE);
                }}
                options={currencies.map((currency) => ({ value: currency.id, label: `${currency.shortCode} · ${currency.name}` }))}
              />
            </div>
          </div>
          <div className="Form_Field">
            <label htmlFor="portfolio-date">{t('portfolio.dateTime')} *</label>
            <div className="Portfolio_When">
              <Global_Input id="portfolio-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <label htmlFor="portfolio-time" className="Portfolio_Hidden_Label">{t('portfolio.time')}</label>
              <Global_Input id="portfolio-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <span className="Field_Hint">{t('portfolio.timeHint')}</span>
          </div>
          {!transfer && (
            <div className="Form_Field">
              <label htmlFor="portfolio-account">{t('portfolio.account')}</label>
              <Global_Dropdown
                id="portfolio-account"
                value={bankAccountId}
                onChange={(next) => setBankAccountId(String(next))}
                options={[
                  { value: NONE, label: t('portfolio.noAccount') },
                  ...accounts.map((account) => ({ value: account.id, label: account.name })),
                ]}
              />
            </div>
          )}
          <div className="Form_Field">
            <label htmlFor="portfolio-notes">{t('portfolio.notes')}</label>
            <Global_Input id="portfolio-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {errorLine}
        </div>
        <div className="Popover_Footer">
          <div className="Form_Action">
            <Simple_Button text={t('portfolio.back')} onClick={() => goTo('asset')} variant="Ghost" />
          </div>
          <div className="Form_Action">
            <Simple_Button type="submit" text={t('common.save')} disabled={saving || !valid} />
          </div>
        </div>
      </form>
    );
  }

  return createPortal(
    <Popover_Shell onClose={onClose} dirty={dirty} confirmDiscard bare>
      {content}
    </Popover_Shell>,
    document.body,
  );
};

export default Portfolio_Transaction_Popover;
