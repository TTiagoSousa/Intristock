import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrencyFormat } from '../../../../../Hooks/useCurrencyFormat';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import Confirm_Popover from '../../../../../Components/Confirm_Popover/Confirm_Popover';
import Global_Pagination from '../../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import { usePagedList } from '../../../../../Hooks/usePagedList';
import { savingsApi, useSavingsPlan, type Savings_Period, type Savings_Plan } from '../../../../../Hooks/Finances/usePersonalSavings';
import { formatDay, localeOf } from '../../Earnings/earningsLabels';
import Savings_Plan_Popover from './Savings_Plan_Popover';
import Savings_Receive_Popover from './Savings_Receive_Popover';
import '../Portfolio.scss';

const pctFormat = (locale: string) => new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
const differs = (a: { gross: number; tax: number }, b: { gross: number; tax: number }) =>
  Math.abs(a.gross - b.gross) >= 0.005 || Math.abs(a.tax - b.tax) >= 0.005;

/** A frase das regras: a taxa de agora, o prazo e as renovações, quando se pagam os juros. */
function useRulesLine(plan: Savings_Plan, renewals: number, rateNow: Savings_Plan['rates'][number] | null) {
  const { t, i18n } = useTranslation();
  const pct = pctFormat(localeOf(i18n.language));
  const parts: string[] = [];
  if (rateNow) {
    const value = rateNow.kind === 'variable' ? Math.max(0, rateNow.ratePct + rateNow.spreadPct) : rateNow.ratePct;
    parts.push(t(rateNow.kind === 'variable' ? 'savings.rateLineVariable' : 'savings.rateLineFixed', { rate: pct.format(value) }));
    if (rateNow.tiers?.length) parts.push(t('savings.rateLineTiers', { count: rateNow.tiers.length }));
  }
  if (plan.termLength) {
    parts.push(t(`savings.termLine_${plan.termUnit}`, { count: plan.termLength }));
    if (plan.renewal === 'same_term')
      parts.push(plan.maxRenewals !== null ? t('savings.renewalLineMax', { done: renewals, max: plan.maxRenewals }) : t('savings.renewalLine', { done: renewals }));
  }
  parts.push(plan.payEvery === 0 ? t('savings.payLineEnd') : t(`savings.payLine_${plan.payUnit}`, { count: plan.payEvery }));
  parts.push(plan.capitalize ? (plan.capitalizeFrom ? t('savings.capitalizeLineFrom') : t('savings.capitalizeLine')) : t('savings.payoutLine'));
  return parts;
}

const Rules_Line = ({ plan, renewals, rateNow }: { plan: Savings_Plan; renewals: number; rateNow: Savings_Plan['rates'][number] | null }) => (
  <span className="Card_Subtitle">{useRulesLine(plan, renewals, rateNow).join(' · ')}</span>
);

/**
 * A conta poupança de um portefólio manual: sem regras, o convite para as pôr; com elas, a taxa e o prazo, os juros a
 * correr, o próximo pagamento, a projeção até ao fim do prazo, os períodos (o que o motor calculou contra o que ficou
 * gravado, com o estado e o repor) e os próximos.
 */
const Savings_Card = ({ portfolioId }: { portfolioId: string }) => {
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const pct = pctFormat(locale);
  const { data, error } = useSavingsPlan(portfolioId);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  // O pagamento de juros que se está a confirmar (ou a corrigir, se já confirmado)
  const [receiving, setReceiving] = useState<Savings_Period | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const periods = usePagedList(data?.periods ?? null, 10);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      return true;
    } catch (reason) {
      setActionError(getErrorMessage(reason));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (error) return <span className="Earnings_Message Bad">{error}</span>;
  // Enquanto carrega, o cartão já no sítio (a piscar): a página não salta quando ele chega
  if (!data)
    return (
      <div className="Card Savings_Invite" aria-busy="true">
        <div className="Card_Header_Text">
          <span className="Portfolio_Pulse Portfolio_Pulse_Name" />
          <span className="Portfolio_Pulse Portfolio_Pulse_Meta" />
        </div>
      </div>
    );

  const plan = data.plan;
  if (!plan)
    return (
      <div className="Card Savings_Invite">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('savings.inviteTitle')}</span>
          <span className="Card_Subtitle">{t('savings.inviteText')}</span>
        </div>
        <button type="button" className="Earnings_Clear" onClick={() => setEditing(true)}>
          {t('savings.setRules')}
        </button>
        {editing && <Savings_Plan_Popover portfolioId={portfolioId} plan={null} onClose={() => setEditing(false)} />}
      </div>
    );

  const summary = data.summary!;
  const money = (value: number) => formatIn(value, plan.currency);
  const net = (value: { gross: number; tax: number; fee?: number }) => value.gross - value.tax - (value.fee ?? 0);
  const toConfirm = (data.periods ?? []).filter((period) => period.status === 'proposed').length;

  const statusPill = (period: Savings_Period) => {
    if (period.before) return <span className="Pill">{t('savings.status_before')}</span>;
    if (period.status === 'edited') return <span className="Pill Warn">{t('savings.status_edited')}</span>;
    if (period.status === 'skipped') return <span className="Pill Bad">{t('savings.status_skipped')}</span>;
    if (period.status === 'auto') return <span className="Pill Ok">{t('savings.status_auto')}</span>;
    if (period.status === 'proposed') return <span className="Pill Warn">{t('savings.status_proposed')}</span>;
    if (period.status === 'confirmed') return <span className="Pill Ok">{t('savings.status_confirmed')}</span>;
    return <span className="Pill">{t('savings.status_pending')}</span>;
  };

  return (
    <>
      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t(`savings.product_${plan.product}`)}</span>
            <Rules_Line plan={plan} renewals={summary.renewals} rateNow={summary.rate} />
          </div>
          <div className="Earnings_Controls">
            <button type="button" className="Earnings_Clear" disabled={busy} onClick={() => void run(() => savingsApi.sync(portfolioId))}>
              {t('savings.syncNow')}
            </button>
            <button type="button" className="Earnings_Clear" onClick={() => setEditing(true)}>
              {t('savings.editRules')}
            </button>
            <button type="button" className="Earnings_Clear Savings_Danger" onClick={() => setRemoving(true)}>
              {t('savings.removeRules')}
            </button>
          </div>
        </div>
        <div className="Earnings_Body">
          {plan.lastError && <span className="Field_Hint Portfolio_Error">{t('savings.lastError', { message: plan.lastError })}</span>}
          {actionError && <span className="Field_Hint Portfolio_Error">{actionError}</span>}
          {toConfirm > 0 && <span className="Field_Hint Savings_To_Confirm">{t('savings.toConfirm', { count: toConfirm })}</span>}

          <div className="Savings_Figures">
            <div className="Savings_Figure">
              <span className="Portfolio_Stat_Label">{t('savings.accrued')}</span>
              <span className="Portfolio_Stat_Value Num Portfolio_In">{money(summary.accrued)}</span>
              <span className="Portfolio_Stat_Sub">{t('savings.accruedHint')}</span>
            </div>
            <div className="Savings_Figure">
              <span className="Portfolio_Stat_Label">{t('savings.nextPayment')}</span>
              <span className="Portfolio_Stat_Value Num">{summary.nextPayment ? money(net(summary.nextPayment)) : '—'}</span>
              <span className="Portfolio_Stat_Sub">
                {summary.nextPayment
                  ? t('savings.nextPaymentSub', { date: formatDay(summary.nextPayment.date, locale), gross: money(summary.nextPayment.gross) })
                  : t('savings.noNextPayment')}
              </span>
            </div>
            <div className="Savings_Figure">
              <span className="Portfolio_Stat_Label">{t('savings.projected')}</span>
              <span className="Portfolio_Stat_Value Num">{money(summary.projected.net)}</span>
              <span className="Portfolio_Stat_Sub">{t('savings.projectedSub', { date: formatDay(summary.projected.until, locale) })}</span>
            </div>
            <div className="Savings_Figure">
              <span className="Portfolio_Stat_Label">{t('savings.termNow')}</span>
              <span className="Portfolio_Stat_Value Num">
                {summary.status === 'matured'
                  ? t('savings.matured')
                  : summary.termEnd
                    ? formatDay(summary.termEnd, locale)
                    : t('savings.noTerm')}
              </span>
              <span className="Portfolio_Stat_Sub">
                {summary.termEnd && summary.status === 'active'
                  ? summary.lastTerm
                    ? t('savings.termEndsHint')
                    : t('savings.termRenewsHint')
                  : t('savings.balanceSub', { amount: money(summary.balance) })}
              </span>
            </div>
          </div>

          {periods.total === 0 ? (
            <span className="Earnings_Message">{t('savings.noPeriods')}</span>
          ) : (
            <>
              <div className="Table_Wrap">
                <table className="Table">
                  <thead>
                    <tr>
                      <th>{t('portfolio.date')}</th>
                      <th>{t('savings.what')}</th>
                      <th className="Right">{t('savings.rate')}</th>
                      <th className="Right">{t('savings.computed')}</th>
                      <th className="Right">{t('savings.recorded')}</th>
                      <th>{t('savings.state')}</th>
                      <th aria-label={t('savings.actions')} />
                    </tr>
                  </thead>
                  <tbody>
                    {periods.pageItems.map((period) => {
                      const off = period.recorded && period.status === 'edited' && differs(period.recorded, period.computed);
                      return (
                        <tr key={period.key}>
                          <td className="Num">{formatDay(period.date, locale)}</td>
                          <td>
                            {t(`savings.event_${period.kind}`)}
                            {period.kind === 'interest' && period.startDate && (
                              <div className="Earnings_Sub">
                                {t('savings.periodRange', { from: formatDay(period.startDate, locale), to: formatDay(period.date, locale) })}
                                {!period.capitalized && ` · ${t('savings.paidOut')}`}
                              </div>
                            )}
                          </td>
                          <td className="Right Num">{period.ratePct !== null ? `${pct.format(period.ratePct)}%` : '—'}</td>
                          <td className="Right Num">
                            {money(net(period.computed))}
                            {period.computed.tax > 0 && <div className="Earnings_Sub">{t('savings.grossTax', { gross: money(period.computed.gross), tax: money(period.computed.tax) })}</div>}
                          </td>
                          <td className={`Right Num ${off ? 'Savings_Off' : ''}`}>
                            {period.status === 'skipped' ? '—' : period.recorded ? money(net(period.recorded)) : '—'}
                            {off && <div className="Earnings_Sub">{t('savings.difference', { amount: money(net(period.recorded!) - net(period.computed)) })}</div>}
                          </td>
                          <td>{statusPill(period)}</td>
                          <td className="Right">
                            {period.periodId && (period.status === 'proposed' || period.status === 'confirmed') && (
                              <button type="button" className="Earnings_Clear" disabled={busy} onClick={() => setReceiving(period)}>
                                {t(period.status === 'proposed' ? 'savings.receive' : 'savings.receiveEdit')}
                              </button>
                            )}
                            {period.periodId && (period.status === 'edited' || period.status === 'skipped' || period.status === 'confirmed') && (
                              <button
                                type="button"
                                className="Earnings_Clear"
                                disabled={busy}
                                onClick={() => void run(() => savingsApi.resetPeriod(portfolioId, period.periodId!))}
                              >
                                {t('savings.reset')}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Global_Pagination
                page={periods.page}
                totalPages={periods.totalPages}
                onPageChange={periods.setPage}
                totalItems={periods.total}
                pageSize={periods.pageSize}
              />
            </>
          )}

          {(data.upcoming?.length ?? 0) > 0 && (
            <div className="Savings_Upcoming">
              <span className="Savings_Section_Title">{t('savings.upcoming')}</span>
              <ul className="Savings_Upcoming_List">
                {data.upcoming!.map((event) => (
                  <li key={event.key}>
                    <span className="Num">{formatDay(event.date, locale)}</span>
                    <span>{t(`savings.event_${event.kind}`)}</span>
                    <span className="Num">{money(net(event.computed))}</span>
                  </li>
                ))}
              </ul>
              <span className="Field_Hint">{t('savings.upcomingHint')}</span>
            </div>
          )}
        </div>
      </div>

      {receiving && (
        <Savings_Receive_Popover
          portfolioId={portfolioId}
          period={receiving}
          taxPct={plan.taxPct}
          currency={plan.currency}
          onClose={() => setReceiving(null)}
        />
      )}
      {editing && <Savings_Plan_Popover portfolioId={portfolioId} plan={plan} onClose={() => setEditing(false)} />}
      {removing && (
        <Confirm_Popover
          title={t('savings.removeTitle')}
          message={t('savings.removeMessage')}
          confirmText={t('savings.removeRules')}
          busy={busy}
          error={actionError}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            if (await run(() => savingsApi.remove(portfolioId))) setRemoving(false);
          }}
        />
      )}
    </>
  );
};

export default Savings_Card;
