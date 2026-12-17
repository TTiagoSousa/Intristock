import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { usePortfolioIncome } from '../../../../Hooks/Finances/usePortfolioInsights';
import Month_Chart from '../../../../Components/Charts/Month_Chart/Month_Chart';
import { useInsightFormat } from './Insights/useInsightFormat';
import '../Earnings/Earnings.scss';
import './Portfolio.scss';

// «Últimos 12 meses» (com a estimativa dos 12 seguintes) ou um ano
const RECENT = 'recent';

/**
 * Os rendimentos dos portefólios: os dividendos e os juros (também os das contas poupança), na moeda do topo. Os
 * cartões (este ano, os últimos 12 meses, quanto rendem ao ano, a estimativa dos próximos 12), as barras de cada mês
 * — os dois empilhados, a estimativa mais clara — e de onde vem cada um.
 */
const Portfolio_Income = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currencies, selectedCurrency } = useCurrency();
  const currencyId = currencies.find((currency) => currency.shortCode === selectedCurrency)?.id ?? '';
  const { data, error, retry, stale } = usePortfolioIncome(currencyId);
  const code = data?.currency.shortCode ?? selectedCurrency;
  const f = useInsightFormat(code);
  const [period, setPeriod] = useState<string>(RECENT);

  const years = useMemo(
    () => [...new Set((data?.months ?? []).map((row) => row.month.slice(0, 4)))].sort((a, b) => b.localeCompare(a)),
    [data],
  );
  // Os meses do gráfico: os reais e, à frente, a estimativa (só nos últimos 12 meses e no ano em curso)
  const chart = useMemo(() => {
    if (!data) return null;
    const actual = data.months.map((row) => ({ ...row, forecast: false }));
    const ahead = data.forecast.map((row) => ({ ...row, forecast: true }));
    const thisYear = String(new Date().getFullYear());
    const rows =
      period === RECENT
        ? [...actual.slice(-12), ...ahead]
        : [...actual, ...(period === thisYear ? ahead : [])].filter((row) => row.month.startsWith(period));
    const todayIndex = rows.findIndex((row) => row.forecast) - 1;
    return { rows, todayIndex: todayIndex >= 0 ? todayIndex : undefined };
  }, [data, period]);

  if (error && !data)
    return (
      <div className="Card Empty_State">
        <span className="Empty_State_Title">{t('portfolio.loadFailed')}</span>
        <button type="button" className="Portfolio_Link" onClick={retry}>
          {t('portfolio.retry')}
        </button>
      </div>
    );

  const totals = data?.totals;
  const empty = data && data.months.length === 0;
  const pick = (kind: 'dividend' | 'interest', forecast: boolean) =>
    (chart?.rows ?? []).map((row) => (row.forecast === forecast ? row[kind] : null));

  return (
    <div className="Earnings Portfolio_Insight">
      <div className="Portfolio_Stats">
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.incomeYear')}</span>
          <span className="Portfolio_Stat_Value Num Portfolio_In">{totals ? f.money(totals.year) : '…'}</span>
          <span className="Portfolio_Stat_Sub Num">
            {totals ? t('portfolio.incomeAll', { value: f.money(totals.all) }) : ''}
          </span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.incomeLast12')}</span>
          <span className="Portfolio_Stat_Value Num">{totals ? f.money(totals.last12) : '…'}</span>
          <span className="Portfolio_Stat_Sub Num">
            {totals ? t('portfolio.incomePerMonth', { value: f.money(totals.last12 / 12) }) : ''}
          </span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.incomeYield')}</span>
          <span className="Portfolio_Stat_Value Num">{totals ? f.share(totals.yieldPct) : '…'}</span>
          <span className="Portfolio_Stat_Sub">{t('portfolio.incomeYieldHint')}</span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.incomeForecast')}</span>
          <span className="Portfolio_Stat_Value Num">{totals ? f.money(totals.forecast12) : '…'}</span>
          <span className="Portfolio_Stat_Sub">{t('portfolio.incomeForecastHint')}</span>
        </div>
      </div>

      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('portfolio.incomeByMonth')}</span>
            <span className="Card_Subtitle">
              {t('portfolio.incomeIn', { currency: code })}
              {data?.estimatedRates ? t('finances.ratesEstimated', { count: data.estimatedRates }) : ''}
            </span>
          </div>
          {years.length > 0 && (
            <div className="Tabs" role="tablist" aria-label={t('portfolio.incomePeriod')}>
              {[RECENT, ...years].map((option) => (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={period === option}
                  className={period === option ? 'Active' : ''}
                  onClick={() => setPeriod(option)}
                >
                  {option === RECENT ? t('portfolio.incomeRecent') : option}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={`Earnings_Body${stale ? ' Portfolio_Changing' : ''}`}>
          {!data ? (
            <div className="Portfolio_Pulse Portfolio_Pulse_Chart" />
          ) : empty ? (
            <div className="Empty_State">
              <span className="Empty_State_Title">{t('portfolio.incomeEmpty')}</span>
              <span className="Empty_State_Text">{t('portfolio.incomeEmptyText')}</span>
            </div>
          ) : (
            <div className="Portfolio_Income_Chart">
              <Month_Chart
                kind="bars"
                categories={(chart?.rows ?? []).map((row) => f.shortMonth(row.month))}
                labels={(chart?.rows ?? []).map(
                  (row) => f.longMonth(row.month) + (row.forecast ? ` · ${t('portfolio.estimate')}` : ''),
                )}
                series={[
                  {
                    id: 'dividend',
                    name: t('portfolio.kind_dividend'),
                    values: pick('dividend', false),
                    colorToken: '--portfolio-chart-line-2',
                    stack: 'income',
                  },
                  {
                    id: 'interest',
                    name: t('portfolio.kind_interest'),
                    values: pick('interest', false),
                    colorToken: '--portfolio-chart-line-1',
                    stack: 'income',
                  },
                  {
                    id: 'dividend-forecast',
                    name: `${t('portfolio.kind_dividend')} · ${t('portfolio.estimate')}`,
                    values: pick('dividend', true),
                    colorToken: '--portfolio-chart-line-2',
                    faded: true,
                    stack: 'income',
                  },
                  {
                    id: 'interest-forecast',
                    name: `${t('portfolio.kind_interest')} · ${t('portfolio.estimate')}`,
                    values: pick('interest', true),
                    colorToken: '--portfolio-chart-line-1',
                    faded: true,
                    stack: 'income',
                  },
                ]}
                stacked
                todayIndex={chart?.todayIndex}
                todayLabel={t('portfolio.todayLine')}
                format={(value) => f.money(value)}
                compact={f.compact}
              />
            </div>
          )}
        </div>
      </div>

      {data && data.sources.length > 0 && (
        <div className="Card Earnings_Card">
          <div className="Card_Header">
            <div className="Card_Header_Text">
              <span className="Card_Title">{t('portfolio.incomeSources')}</span>
              <span className="Card_Subtitle">{t('portfolio.incomeSourcesHint')}</span>
            </div>
          </div>
          <div className="Earnings_Body">
            <div className="Table_Wrap">
              <table className="Table">
                <thead>
                  <tr>
                    <th>{t('portfolio.incomeSource')}</th>
                    <th>{t('portfolio.kindColumn')}</th>
                    <th className="Right">{t('portfolio.incomePayments')}</th>
                    <th className="Right">{t('portfolio.incomeLast12')}</th>
                    <th className="Right">{t('portfolio.incomeTotal')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sources.map((source) => (
                    <tr
                      key={source.key}
                      className={source.assetId ? 'Clickable' : undefined}
                      onClick={source.assetId ? () => navigate(`/Portefolio/ativo/${source.assetId}`) : undefined}
                    >
                      <td>
                        <span className="Earnings_Strong">{source.name}</span>
                        {source.ticker && <span className="Portfolio_Muted"> · {source.ticker}</span>}
                      </td>
                      <td>{t(`portfolio.kind_${source.kind}`)}</td>
                      <td className="Right Num">{source.count}</td>
                      <td className="Right Num">{f.money(source.last12)}</td>
                      <td className={`Right Num ${f.tone(source.total)}`}>{f.money(source.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Portfolio_Income;
