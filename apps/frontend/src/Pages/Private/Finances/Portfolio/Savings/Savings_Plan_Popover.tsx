import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../../Components/Popover_Shell/Popover_Shell';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import { useCurrency } from '../../../../../Contexts/Currency_Context';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import { usePortfolioTransaction } from '../../../../../Hooks/Finances/usePersonalPortfolio';
import { localToday, parseAmount } from '../../../../../Hooks/Finances/portfolioInput';
import {
  SAVINGS_DAY_COUNTS,
  SAVINGS_MATURITY_TARGETS,
  SAVINGS_PENALTIES,
  SAVINGS_PRODUCTS,
  SAVINGS_TOP_UPS,
  SAVINGS_UNITS,
  SAVINGS_WITHDRAWALS,
  savingsApi,
  type Savings_Dry_Run,
  type Savings_Plan,
  type Savings_Plan_Body,
  type Savings_Product,
} from '../../../../../Hooks/Finances/usePersonalSavings';
import { Plus, Trash } from '../../../../../Imports/icons';
import Savings_Review from './Savings_Review';
import { draftKey } from '../../../../../utils/draftKey';
import '../Portfolio.scss';

const NONE = '__none';

// Os números ficam em texto enquanto se escrevem ("0,5", "1.000")
type Rate_Row = {
  // A chave da linha no ecrã (não vai no pedido)
  key: string;
  fromDate: string;
  kind: 'fixed' | 'variable';
  ratePct: string;
  spreadPct: string;
  indexTenor: string;
  reviewEveryMonths: string;
  tiers: { key: string; upTo: string; ratePct: string }[];
  tierMode: 'marginal' | 'whole';
};
type Contribution_Row = {
  // A chave da linha no ecrã (não vai no pedido)
  key: string;
  id?: string;
  amount: string;
  everyMonths: string;
  day: string;
  fromDate: string;
  toDate: string;
  bankAccountId: string;
  active: boolean;
};

const text = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value).replace('.', ','));
const money = (raw: string) => (raw.trim() ? parseAmount(raw) : null);
const pct = (raw: string) => (raw.trim() ? parseAmount(raw, { groupDot: false }) : null);
const int = (raw: string) => (raw.trim() && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : null);

// O que muda por omissão ao escolher o produto (como os bancos costumam fazer)
const PRODUCT_DEFAULTS: Record<Savings_Product, Partial<Form>> = {
  savings: { termLength: '', topUps: 'free', withdrawals: 'free', payEvery: '1', payUnit: 'months', capitalize: true, penalty: 'none' },
  term: { termLength: '12', termUnit: 'months', topUps: 'none', withdrawals: 'total_only', payEvery: '0', capitalize: false, penalty: 'all_interest' },
  term_topup: { termLength: '12', termUnit: 'months', topUps: 'limited', withdrawals: 'partial', payEvery: '0', capitalize: false, penalty: 'all_interest' },
  plan: { termLength: '12', termUnit: 'months', topUps: 'free', withdrawals: 'total_only', payEvery: '0', capitalize: true, penalty: 'all_interest' },
};

type Form = {
  product: Savings_Product;
  currencyId: string;
  bankAccountId: string;
  startDate: string;
  termLength: string;
  termUnit: Savings_Plan_Body['termUnit'];
  renewal: Savings_Plan_Body['renewal'];
  maxRenewals: string;
  maturityTarget: Savings_Plan_Body['maturityTarget'];
  maturityPortfolioId: string;
  minOpening: string;
  minBalance: string;
  maxBalance: string;
  topUps: Savings_Plan_Body['topUps'];
  topUpMin: string;
  topUpMax: string;
  topUpTotalMax: string;
  topUpUntil: string;
  withdrawals: Savings_Plan_Body['withdrawals'];
  penalty: Savings_Plan_Body['penalty'];
  penaltyValue: string;
  payEvery: string;
  payUnit: Savings_Plan_Body['payUnit'];
  payDay: string;
  capitalize: boolean;
  capitalizeFrom: string;
  payoutTarget: Savings_Plan_Body['payoutTarget'];
  payoutPortfolioId: string;
  dayCount: Savings_Plan_Body['dayCount'];
  taxPct: string;
  confirmPayments: boolean;
  generateFrom: string;
  rates: Rate_Row[];
  contributions: Contribution_Row[];
};

const emptyRate = (fromDate: string): Rate_Row => ({
  key: draftKey(),
  fromDate,
  kind: 'fixed',
  ratePct: '',
  spreadPct: '',
  indexTenor: '',
  reviewEveryMonths: '',
  tiers: [],
  tierMode: 'marginal',
});

function initialForm(plan: Savings_Plan | null, currencyId: string): Form {
  const today = localToday();
  if (!plan)
    return {
      product: 'savings',
      currencyId,
      bankAccountId: NONE,
      startDate: today,
      termLength: '',
      termUnit: 'months',
      renewal: 'none',
      maxRenewals: '',
      maturityTarget: 'stay',
      maturityPortfolioId: NONE,
      minOpening: '',
      minBalance: '',
      maxBalance: '',
      topUps: 'free',
      topUpMin: '',
      topUpMax: '',
      topUpTotalMax: '',
      topUpUntil: '',
      withdrawals: 'free',
      penalty: 'none',
      penaltyValue: '',
      payEvery: '1',
      payUnit: 'months',
      payDay: '',
      capitalize: true,
      capitalizeFrom: '',
      payoutTarget: 'out',
      payoutPortfolioId: NONE,
      dayCount: 'act_360',
      taxPct: '28',
      confirmPayments: false,
      generateFrom: today,
      rates: [emptyRate(today)],
      contributions: [],
    };
  return {
    product: plan.product,
    currencyId: plan.currencyId,
    bankAccountId: plan.bankAccountId ?? NONE,
    startDate: plan.startDate,
    termLength: text(plan.termLength),
    termUnit: plan.termUnit,
    renewal: plan.renewal,
    maxRenewals: text(plan.maxRenewals),
    maturityTarget: plan.maturityTarget,
    maturityPortfolioId: plan.maturityPortfolioId ?? NONE,
    minOpening: text(plan.minOpening),
    minBalance: text(plan.minBalance),
    maxBalance: text(plan.maxBalance),
    topUps: plan.topUps,
    topUpMin: text(plan.topUpMin),
    topUpMax: text(plan.topUpMax),
    topUpTotalMax: text(plan.topUpTotalMax),
    topUpUntil: plan.topUpUntil ?? '',
    withdrawals: plan.withdrawals,
    penalty: plan.penalty,
    penaltyValue: text(plan.penaltyValue),
    payEvery: String(plan.payEvery),
    payUnit: plan.payUnit,
    payDay: text(plan.payDay),
    capitalize: plan.capitalize,
    capitalizeFrom: plan.capitalizeFrom ?? '',
    payoutTarget: plan.payoutTarget,
    payoutPortfolioId: plan.payoutPortfolioId ?? NONE,
    dayCount: plan.dayCount,
    taxPct: text(plan.taxPct),
    confirmPayments: plan.confirmPayments,
    generateFrom: plan.generateFrom,
    rates: plan.rates.map((rate) => ({
      key: draftKey(),
      fromDate: rate.fromDate,
      kind: rate.kind,
      ratePct: text(rate.ratePct),
      spreadPct: text(rate.spreadPct),
      indexTenor: text(rate.indexTenor),
      reviewEveryMonths: text(rate.reviewEveryMonths),
      tiers: (rate.tiers ?? []).map((tier) => ({ key: draftKey(), upTo: text(tier.upTo), ratePct: text(tier.ratePct) })),
      tierMode: rate.tierMode,
    })),
    contributions: plan.contributions.map((c) => ({
      key: c.id ?? draftKey(),
      id: c.id,
      amount: text(c.amount),
      everyMonths: String(c.everyMonths),
      day: String(c.day),
      fromDate: c.fromDate,
      toDate: c.toDate ?? '',
      bankAccountId: c.bankAccountId ?? NONE,
      active: c.active,
    })),
  };
}

/** O formulário em texto no corpo do pedido; com um campo mal escrito, a chave dele (para a mensagem). */
function toBody(form: Form): { body: Savings_Plan_Body } | { invalid: string } {
  const orNull = (value: string) => (value === NONE ? null : value);
  const hasTerm = form.product !== 'savings' || !!form.termLength.trim();
  const numbers = {
    termLength: hasTerm ? int(form.termLength) : null,
    maxRenewals: int(form.maxRenewals),
    payEvery: int(form.payEvery),
    payDay: int(form.payDay),
    taxPct: pct(form.taxPct),
    penaltyValue: pct(form.penaltyValue),
  };
  if (hasTerm && !numbers.termLength) return { invalid: 'termLength' };
  if (numbers.payEvery === null) return { invalid: 'payEvery' };
  if (numbers.taxPct === null) return { invalid: 'taxPct' };
  for (const key of ['minOpening', 'minBalance', 'maxBalance', 'topUpMin', 'topUpMax', 'topUpTotalMax'] as const)
    if (form[key].trim() && money(form[key]) === null) return { invalid: key };
  const rates = [];
  for (const rate of form.rates) {
    const ratePct = pct(rate.ratePct);
    if (!rate.fromDate || ratePct === null) return { invalid: 'rates' };
    const tiers = rate.kind === 'fixed' ? rate.tiers.map((tier) => ({ upTo: money(tier.upTo), ratePct: pct(tier.ratePct) })) : [];
    if (tiers.some((tier) => tier.ratePct === null)) return { invalid: 'tiers' };
    rates.push({
      fromDate: rate.fromDate,
      kind: rate.kind,
      ratePct,
      spreadPct: pct(rate.spreadPct) ?? 0,
      indexTenor: int(rate.indexTenor),
      reviewEveryMonths: int(rate.reviewEveryMonths),
      tiers: tiers.length ? tiers.map((tier) => ({ upTo: tier.upTo, ratePct: tier.ratePct ?? 0 })) : null,
      tierMode: rate.tierMode,
    });
  }
  const contributions = [];
  for (const c of form.contributions) {
    const amount = money(c.amount);
    const everyMonths = int(c.everyMonths);
    const day = int(c.day);
    if (!amount || !everyMonths || !day || !c.fromDate) return { invalid: 'contributions' };
    contributions.push({
      ...(c.id ? { id: c.id } : {}),
      amount,
      everyMonths,
      day,
      fromDate: c.fromDate,
      toDate: c.toDate || null,
      bankAccountId: orNull(c.bankAccountId),
      active: c.active,
    });
  }
  return {
    body: {
      product: form.product,
      currencyId: form.currencyId,
      bankAccountId: orNull(form.bankAccountId),
      startDate: form.startDate,
      termLength: numbers.termLength,
      termUnit: form.termUnit,
      renewal: form.renewal,
      maxRenewals: form.renewal === 'same_term' ? numbers.maxRenewals : null,
      maturityTarget: form.maturityTarget,
      maturityPortfolioId: form.maturityTarget === 'portfolio' ? orNull(form.maturityPortfolioId) : null,
      minOpening: money(form.minOpening),
      minBalance: money(form.minBalance),
      maxBalance: money(form.maxBalance),
      topUps: form.topUps,
      topUpMin: money(form.topUpMin),
      topUpMax: money(form.topUpMax),
      topUpTotalMax: money(form.topUpTotalMax),
      topUpUntil: form.topUpUntil || null,
      withdrawals: form.withdrawals,
      penalty: form.penalty,
      penaltyValue: numbers.penaltyValue,
      payEvery: numbers.payEvery,
      payUnit: form.payUnit,
      payDay: numbers.payDay,
      capitalize: form.capitalize,
      capitalizeFrom: form.capitalize ? form.capitalizeFrom || null : null,
      payoutTarget: form.payoutTarget,
      payoutPortfolioId: form.payoutTarget === 'portfolio' ? orNull(form.payoutPortfolioId) : null,
      dayCount: form.dayCount,
      taxPct: numbers.taxPct,
      confirmPayments: form.confirmPayments,
      generateFrom: form.generateFrom || null,
      rates,
      contributions,
    },
  };
}

/**
 * As regras do banco de uma conta poupança ou de um depósito a prazo, por secções: o produto e o prazo, as taxas
 * (fixas, com escalões, ou variáveis, a partir de um dia), os juros (quando se pagam, se ficam na conta, a
 * retenção), os montantes, reforços e levantamentos, os reforços programados e de quando em diante se grava. Antes
 * de gravar mostra o que muda nos períodos já gravados.
 */
const Savings_Plan_Popover = ({
  portfolioId,
  plan,
  onClose,
}: {
  portfolioId: string;
  plan: Savings_Plan | null;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const { currencies, selectedCurrency } = useCurrency();
  const { portfolios, bankAccounts } = usePortfolioTransaction();
  const defaultCurrency = (currencies.find((c) => c.shortCode === selectedCurrency) ?? currencies[0])?.id ?? '';
  const [form, setForm] = useState<Form>(() => initialForm(plan, defaultCurrency));
  const [review, setReview] = useState<{ body: Savings_Plan_Body; result: Savings_Dry_Run } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setDirty(true);
    setForm((current) => ({ ...current, [key]: value }));
  };
  const setRate = (index: number, patch: Partial<Rate_Row>) =>
    set('rates', form.rates.map((rate, i) => (i === index ? { ...rate, ...patch } : rate)));
  const setContribution = (index: number, patch: Partial<Contribution_Row>) =>
    set('contributions', form.contributions.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  const chooseProduct = (product: Savings_Product) => {
    setDirty(true);
    setForm((current) => ({ ...current, ...PRODUCT_DEFAULTS[product], product }));
  };

  const currencyId = form.currencyId || defaultCurrency;
  const accounts = bankAccounts.filter((a) => a.currencyId === currencyId && a.status === 'active');
  const accountOptions = [{ value: NONE, label: t('portfolio.noAccount') }, ...accounts.map((a) => ({ value: a.id, label: a.name }))];
  const targets = portfolios.filter((p) => p.source !== 'api' && p.id !== portfolioId);
  const targetOptions = [{ value: NONE, label: t('savings.choosePortfolio') }, ...targets.map((p) => ({ value: p.id, label: p.name }))];
  const hasTerm = form.product !== 'savings' || !!form.termLength.trim();
  const unitOptions = SAVINGS_UNITS.map((unit) => ({ value: unit, label: t(`savings.unit_${unit}`) }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const parsed = toBody({ ...form, currencyId });
    if ('invalid' in parsed) return setError(t(`savings.invalid_${parsed.invalid}`));
    setBusy(true);
    try {
      setReview({ body: parsed.body, result: await savingsApi.preview(portfolioId, parsed.body) });
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!review || busy) return;
    setBusy(true);
    setError(null);
    try {
      await savingsApi.save(portfolioId, review.body);
      setDirty(false);
      onClose();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const field = (id: string, label: string, input: React.ReactNode, hint?: string) => (
    <div className="Form_Field">
      <label htmlFor={id}>{label}</label>
      {input}
      {hint && <span className="Field_Hint">{hint}</span>}
    </div>
  );
  const textInput = (id: string, key: keyof Form, placeholder?: string) => (
    <Global_Input id={id} inputMode="decimal" value={form[key] as string} placeholder={placeholder} onChange={(e) => set(key, e.target.value as never)} />
  );
  const dateInput = (id: string, key: keyof Form) => (
    <Global_Input id={id} type="date" value={form[key] as string} onChange={(e) => set(key, e.target.value as never)} />
  );
  const dropdown = <K extends keyof Form>(id: string, key: K, options: { value: string; label: string }[]) => (
    <Global_Dropdown id={id} value={form[key] as string} onChange={(next) => set(key, String(next) as Form[K])} options={options} />
  );

  return createPortal(
    <Popover_Shell onClose={onClose} className="Wide" dirty={dirty || busy} confirmDiscard closeOnEscape={!busy} as="form" onSubmit={submit}>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{plan ? t('savings.editTitle') : t('savings.newTitle')}</span>
          <span className="Popover_Subtitle">{review ? t('savings.reviewSubtitle') : t('savings.editSubtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      {review ? (
        <div className="Popover_Body Single_Column">
          <Savings_Review result={review.result} currency={currencies.find((c) => c.id === review.body.currencyId) ?? null} />
          {error && <span className="Field_Hint Portfolio_Error">{error}</span>}
        </div>
      ) : (
        <div className="Popover_Body Single_Column Savings_Editor">
          <section className="Savings_Section">
            <span className="Savings_Section_Title">{t('savings.sectionProduct')}</span>
            <div className="Tabs" role="group" aria-label={t('savings.product')}>
              {SAVINGS_PRODUCTS.map((product) => (
                <button key={product} type="button" className={form.product === product ? 'Active' : ''} aria-pressed={form.product === product} onClick={() => chooseProduct(product)}>
                  {t(`savings.product_${product}`)}
                </button>
              ))}
            </div>
            <span className="Field_Hint">{t(`savings.productHint_${form.product}`)}</span>
            <div className="Savings_Grid">
              {field(
                'savings-currency',
                `${t('portfolio.currency')} *`,
                <Global_Dropdown
                  id="savings-currency"
                  value={currencyId}
                  onChange={(next) => {
                    set('currencyId', String(next));
                    setForm((current) => ({ ...current, bankAccountId: NONE }));
                  }}
                  options={currencies.map((c) => ({ value: c.id, label: `${c.shortCode} · ${c.name}` }))}
                />,
              )}
              {field('savings-account', t('savings.account'), dropdown('savings-account', 'bankAccountId', accountOptions))}
              {field('savings-start', `${t('savings.startDate')} *`, dateInput('savings-start', 'startDate'))}
            </div>
          </section>

          {hasTerm && (
            <section className="Savings_Section">
              <span className="Savings_Section_Title">{t('savings.sectionTerm')}</span>
              <div className="Savings_Grid">
                {field('savings-term', `${t('savings.term')} *`, textInput('savings-term', 'termLength'))}
                {field('savings-term-unit', t('savings.unit'), dropdown('savings-term-unit', 'termUnit', unitOptions), t('savings.termUnitHint'))}
                {field(
                  'savings-renewal',
                  t('savings.renewal'),
                  dropdown('savings-renewal', 'renewal', [
                    { value: 'none', label: t('savings.renewal_none') },
                    { value: 'same_term', label: t('savings.renewal_same_term') },
                  ]),
                )}
                {form.renewal === 'same_term' &&
                  field('savings-max-renewals', t('savings.maxRenewals'), textInput('savings-max-renewals', 'maxRenewals', t('savings.noLimit')), t('savings.maxRenewalsHint'))}
                {field(
                  'savings-maturity',
                  t('savings.maturityTarget'),
                  dropdown('savings-maturity', 'maturityTarget', SAVINGS_MATURITY_TARGETS.map((v) => ({ value: v, label: t(`savings.maturity_${v}`) }))),
                )}
                {form.maturityTarget === 'portfolio' &&
                  field('savings-maturity-portfolio', t('savings.targetPortfolio'), dropdown('savings-maturity-portfolio', 'maturityPortfolioId', targetOptions))}
              </div>
            </section>
          )}

          <section className="Savings_Section">
            <div className="Savings_Section_Head">
              <span className="Savings_Section_Title">{t('savings.sectionRates')}</span>
              <button type="button" className="Hint_Action" onClick={() => set('rates', [...form.rates, emptyRate(localToday())])}>
                {t('savings.addRate')}
              </button>
            </div>
            <span className="Field_Hint">{t('savings.ratesHint')}</span>
            <div className="Savings_Rows">
              {form.rates.map((rate, index) => (
                <div key={rate.key} className="Savings_Rate">
                  <div className="Savings_Row">
                    {field(`savings-rate-${index}-from`, t('savings.rateFrom'), <Global_Input id={`savings-rate-${index}-from`} type="date" value={rate.fromDate} onChange={(e) => setRate(index, { fromDate: e.target.value })} />)}
                    {field(
                      `savings-rate-${index}-kind`,
                      t('savings.rateKind'),
                      <Global_Dropdown
                        id={`savings-rate-${index}-kind`}
                        value={rate.kind}
                        onChange={(next) => setRate(index, { kind: String(next) as Rate_Row['kind'] })}
                        options={[
                          { value: 'fixed', label: t('savings.rate_fixed') },
                          { value: 'variable', label: t('savings.rate_variable') },
                        ]}
                      />,
                    )}
                    {field(
                      `savings-rate-${index}-rate`,
                      rate.kind === 'variable' ? t('savings.indexValue') : t('savings.tanb'),
                      <Global_Input id={`savings-rate-${index}-rate`} inputMode="decimal" value={rate.ratePct} placeholder="0,50" onChange={(e) => setRate(index, { ratePct: e.target.value })} />,
                    )}
                    {rate.kind === 'variable' &&
                      field(`savings-rate-${index}-spread`, t('savings.spread'), <Global_Input id={`savings-rate-${index}-spread`} inputMode="decimal" value={rate.spreadPct} placeholder="0" onChange={(e) => setRate(index, { spreadPct: e.target.value })} />)}
                    {rate.kind === 'variable' &&
                      field(
                        `savings-rate-${index}-tenor`,
                        t('savings.indexTenor'),
                        <Global_Dropdown
                          id={`savings-rate-${index}-tenor`}
                          value={rate.indexTenor || NONE}
                          onChange={(next) => setRate(index, { indexTenor: next === NONE ? '' : String(next) })}
                          options={[{ value: NONE, label: '—' }, ...[1, 3, 6, 12].map((m) => ({ value: String(m), label: t('savings.euribor', { months: m }) }))]}
                        />,
                      )}
                    {field(
                      `savings-rate-${index}-review`,
                      t('savings.reviewEvery'),
                      <Global_Input id={`savings-rate-${index}-review`} value={rate.reviewEveryMonths} placeholder={t('savings.never')} onChange={(e) => setRate(index, { reviewEveryMonths: e.target.value })} />,
                    )}
                    <button
                      type="button"
                      className="Row_Action Danger Savings_Remove"
                      disabled={form.rates.length === 1}
                      aria-label={t('common.delete')}
                      title={t('common.delete')}
                      onClick={() => set('rates', form.rates.filter((_, i) => i !== index))}
                    >
                      <Trash />
                    </button>
                  </div>
                  {rate.kind === 'fixed' && (
                    <div className="Savings_Tiers">
                      {rate.tiers.map((tier, tierIndex) => (
                        <div key={tier.key} className="Savings_Tier">
                          <label className="Field_Hint" htmlFor={`savings-rate-${index}-tier-${tierIndex}-cap`}>{t('savings.tierUpTo')}</label>
                          <Global_Input
                            id={`savings-rate-${index}-tier-${tierIndex}-cap`}
                            inputMode="decimal"
                            value={tier.upTo}
                           
                            placeholder={t('savings.noCap')}
                            onChange={(e) => setRate(index, { tiers: rate.tiers.map((x, i) => (i === tierIndex ? { ...x, upTo: e.target.value } : x)) })}
                          />
                          <label className="Field_Hint" htmlFor={`savings-rate-${index}-tier-${tierIndex}-rate`}>{t('savings.tierRate')}</label>
                          <Global_Input
                            id={`savings-rate-${index}-tier-${tierIndex}-rate`}
                            inputMode="decimal"
                            value={tier.ratePct}
                            onChange={(e) => setRate(index, { tiers: rate.tiers.map((x, i) => (i === tierIndex ? { ...x, ratePct: e.target.value } : x)) })}
                          />
                          <button
                            type="button"
                            className="Row_Action Danger"
                            aria-label={t('common.delete')}
                            onClick={() => setRate(index, { tiers: rate.tiers.filter((_, i) => i !== tierIndex) })}
                          >
                            <Trash />
                          </button>
                        </div>
                      ))}
                      <div className="Savings_Tier_Tools">
                        <button type="button" className="Hint_Action" onClick={() => setRate(index, { tiers: [...rate.tiers, { key: draftKey(), upTo: '', ratePct: '' }] })}>
                          {t('savings.addTier')}
                        </button>
                        {rate.tiers.length > 0 && (
                          <Global_Dropdown
                            value={rate.tierMode}
                            onChange={(next) => setRate(index, { tierMode: String(next) as Rate_Row['tierMode'] })}
                            options={[
                              { value: 'marginal', label: t('savings.tier_marginal') },
                              { value: 'whole', label: t('savings.tier_whole') },
                            ]}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="Savings_Section">
            <span className="Savings_Section_Title">{t('savings.sectionInterest')}</span>
            <label className="Savings_Check">
              <input type="checkbox" checked={form.payEvery === '0'} disabled={!hasTerm} onChange={(e) => set('payEvery', e.target.checked ? '0' : '1')} />
              <span>{t('savings.payAtEnd')}</span>
            </label>
            <div className="Savings_Grid">
              {form.payEvery !== '0' && field('savings-pay-every', t('savings.payEvery'), textInput('savings-pay-every', 'payEvery'))}
              {form.payEvery !== '0' && field('savings-pay-unit', t('savings.unit'), dropdown('savings-pay-unit', 'payUnit', unitOptions))}
              {form.payEvery !== '0' && form.payUnit === 'months' &&
                field('savings-pay-day', t('savings.payDay'), textInput('savings-pay-day', 'payDay', t('savings.payDayDefault')))}
              {field(
                'savings-day-count',
                t('savings.dayCount'),
                dropdown('savings-day-count', 'dayCount', SAVINGS_DAY_COUNTS.map((v) => ({ value: v, label: t(`savings.dayCount_${v}`) }))),
              )}
              {field('savings-tax', t('savings.taxPct'), textInput('savings-tax', 'taxPct'), t('savings.taxHint'))}
            </div>
            <label className="Savings_Check">
              <input type="checkbox" checked={form.confirmPayments} onChange={(e) => set('confirmPayments', e.target.checked)} />
              <span>{t('savings.confirmPayments')}</span>
            </label>
            <span className="Field_Hint">{t('savings.confirmPaymentsHint')}</span>
            <label className="Savings_Check">
              <input type="checkbox" checked={form.capitalize} onChange={(e) => set('capitalize', e.target.checked)} />
              <span>{t('savings.capitalize')}</span>
            </label>
            <div className="Savings_Grid">
              {form.capitalize && field('savings-capitalize-from', t('savings.capitalizeFrom'), dateInput('savings-capitalize-from', 'capitalizeFrom'), t('savings.capitalizeFromHint'))}
              {(!form.capitalize || form.capitalizeFrom) &&
                field(
                  'savings-payout',
                  t('savings.payoutTarget'),
                  dropdown('savings-payout', 'payoutTarget', [
                    { value: 'out', label: t('savings.payout_out') },
                    { value: 'portfolio', label: t('savings.payout_portfolio') },
                  ]),
                )}
              {(!form.capitalize || form.capitalizeFrom) && form.payoutTarget === 'portfolio' &&
                field('savings-payout-portfolio', t('savings.targetPortfolio'), dropdown('savings-payout-portfolio', 'payoutPortfolioId', targetOptions))}
            </div>
          </section>

          <section className="Savings_Section">
            <span className="Savings_Section_Title">{t('savings.sectionLimits')}</span>
            <div className="Savings_Grid">
              {field('savings-min-opening', t('savings.minOpening'), textInput('savings-min-opening', 'minOpening'))}
              {field('savings-min-balance', t('savings.minBalance'), textInput('savings-min-balance', 'minBalance'))}
              {field('savings-max-balance', t('savings.maxBalance'), textInput('savings-max-balance', 'maxBalance'))}
              {field('savings-top-ups', t('savings.topUps'), dropdown('savings-top-ups', 'topUps', SAVINGS_TOP_UPS.map((v) => ({ value: v, label: t(`savings.topUps_${v}`) }))))}
              {form.topUps === 'limited' && field('savings-top-up-min', t('savings.topUpMin'), textInput('savings-top-up-min', 'topUpMin'))}
              {form.topUps === 'limited' && field('savings-top-up-max', t('savings.topUpMax'), textInput('savings-top-up-max', 'topUpMax'))}
              {form.topUps === 'limited' && field('savings-top-up-total', t('savings.topUpTotalMax'), textInput('savings-top-up-total', 'topUpTotalMax'))}
              {form.topUps === 'limited' && field('savings-top-up-until', t('savings.topUpUntil'), dateInput('savings-top-up-until', 'topUpUntil'))}
              {field(
                'savings-withdrawals',
                t('savings.withdrawals'),
                dropdown('savings-withdrawals', 'withdrawals', SAVINGS_WITHDRAWALS.map((v) => ({ value: v, label: t(`savings.withdrawals_${v}`) }))),
                hasTerm ? t('savings.withdrawalsHint') : undefined,
              )}
              {hasTerm &&
                field('savings-penalty', t('savings.penalty'), dropdown('savings-penalty', 'penalty', SAVINGS_PENALTIES.map((v) => ({ value: v, label: t(`savings.penalty_${v}`) }))))}
              {hasTerm && (form.penalty === 'pct_interest' || form.penalty === 'lower_rate') &&
                field('savings-penalty-value', t(`savings.penaltyValue_${form.penalty}`), textInput('savings-penalty-value', 'penaltyValue'))}
            </div>
          </section>

          {form.topUps !== 'none' && (
            <section className="Savings_Section">
              <div className="Savings_Section_Head">
                <span className="Savings_Section_Title">{t('savings.sectionContributions')}</span>
                {form.contributions.length < 10 && (
                  <button
                    type="button"
                    className="Hint_Action Savings_Add"
                    onClick={() =>
                      set('contributions', [
                        ...form.contributions,
                        { key: draftKey(), amount: '', everyMonths: '1', day: '1', fromDate: localToday(), toDate: '', bankAccountId: NONE, active: true },
                      ])
                    }
                  >
                    <Plus /> {t('savings.addContribution')}
                  </button>
                )}
              </div>
              <span className="Field_Hint">{t('savings.contributionsHint')}</span>
              {form.contributions.map((c, index) => (
                <div key={c.key} className="Savings_Row">
                  {field(`savings-contribution-${index}-amount`, t('portfolio.amount'), <Global_Input id={`savings-contribution-${index}-amount`} inputMode="decimal" value={c.amount} onChange={(e) => setContribution(index, { amount: e.target.value })} />)}
                  {field(`savings-contribution-${index}-every`, t('savings.everyMonths'), <Global_Input id={`savings-contribution-${index}-every`} value={c.everyMonths} onChange={(e) => setContribution(index, { everyMonths: e.target.value })} />)}
                  {field(`savings-contribution-${index}-day`, t('savings.day'), <Global_Input id={`savings-contribution-${index}-day`} value={c.day} onChange={(e) => setContribution(index, { day: e.target.value })} />)}
                  {field(`savings-contribution-${index}-from`, t('savings.from'), <Global_Input id={`savings-contribution-${index}-from`} type="date" value={c.fromDate} onChange={(e) => setContribution(index, { fromDate: e.target.value })} />)}
                  {field(`savings-contribution-${index}-until`, t('savings.until'), <Global_Input id={`savings-contribution-${index}-until`} type="date" value={c.toDate} onChange={(e) => setContribution(index, { toDate: e.target.value })} />)}
                  {field(
                    `savings-contribution-${index}-account`,
                    t('savings.fromAccount'),
                    <Global_Dropdown id={`savings-contribution-${index}-account`} value={c.bankAccountId} onChange={(next) => setContribution(index, { bankAccountId: String(next) })} options={accountOptions} />,
                  )}
                  <label className="Savings_Check Savings_Row_Check">
                    <input type="checkbox" checked={c.active} onChange={(e) => setContribution(index, { active: e.target.checked })} />
                    <span>{t('savings.active')}</span>
                  </label>
                  <button
                    type="button"
                    className="Row_Action Danger Savings_Remove"
                    aria-label={t('common.delete')}
                    title={t('common.delete')}
                    onClick={() => set('contributions', form.contributions.filter((_, i) => i !== index))}
                  >
                    <Trash />
                  </button>
                </div>
              ))}
            </section>
          )}

          <section className="Savings_Section">
            <span className="Savings_Section_Title">{t('savings.sectionRecord')}</span>
            <div className="Savings_Grid">
              {field('savings-generate-from', t('savings.generateFrom'), dateInput('savings-generate-from', 'generateFrom'), t('savings.generateFromHint'))}
            </div>
          </section>
          {error && <span className="Field_Hint Portfolio_Error">{error}</span>}
        </div>
      )}

      <div className="Popover_Footer">
        <div className="Form_Action">
          {review ? (
            <Simple_Button text={t('portfolio.back')} variant="Ghost" onClick={() => setReview(null)} disabled={busy} />
          ) : (
            <Simple_Button text={t('common.cancel')} variant="Ghost" onClick={onClose} disabled={busy} />
          )}
        </div>
        <div className="Form_Action">
          {review ? (
            <Simple_Button text={t('common.save')} onClick={() => void save()} disabled={busy} />
          ) : (
            <Simple_Button type="submit" text={t('savings.review')} disabled={busy || !form.rates.length} />
          )}
        </div>
      </div>
    </Popover_Shell>,
    document.body,
  );
};

export default Savings_Plan_Popover;
