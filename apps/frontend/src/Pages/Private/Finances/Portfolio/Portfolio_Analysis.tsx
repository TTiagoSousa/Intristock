import { useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { usePortfolioAnalysis, type Exposure_Group } from '../../../../Hooks/Finances/usePortfolioInsights';
import Portfolio_Chart from './Portfolio_Chart';
import { useInsightFormat } from './Insights/useInsightFormat';
import '../Earnings/Earnings.scss';
import './Portfolio.scss';

// O limite da concentração (a parte de um ativo no total a partir da qual avisa), no browser
const LIMIT_KEY = 'intristock-portfolio-concentration';
const LIMITS = [10, 20, 25, 33, 50];
const readLimit = () => {
  try {
    const saved = Number(localStorage.getItem(LIMIT_KEY));
    return LIMITS.includes(saved) ? saved : 25;
  } catch {
    return 25;
  }
};
// A cor de uma célula da grelha chega ao máximo a esta percentagem
const HEAT_FULL_PCT = 10;
const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));

/**
 * A análise do portefólio, na moeda do topo: a rentabilidade de cada mês e de cada ano (a TWR: os depósitos não
 * contam), as quedas desde o máximo (a maior, quando foi e quanto tempo levou a recuperar), a exposição de hoje por
 * moeda, país e tipo, e o peso de cada ativo com o aviso acima do limite escolhido.
 */
const Portfolio_Analysis = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currencies, selectedCurrency } = useCurrency();
  const currencyId = currencies.find((currency) => currency.shortCode === selectedCurrency)?.id ?? '';
  const { data, error, retry, stale } = usePortfolioAnalysis(currencyId);
  const code = data?.currency?.shortCode ?? selectedCurrency;
  const f = useInsightFormat(code);
  const [limit, setLimit] = useState(readLimit);
  const chooseLimit = (next: number) => {
    setLimit(next);
    try {
      localStorage.setItem(LIMIT_KEY, String(next));
    } catch {
      // Sem armazenamento, só para esta visita
    }
  };

  const regions = useMemo(() => {
    try {
      return new Intl.DisplayNames(f.locale, { type: 'region' });
    } catch {
      return null;
    }
  }, [f.locale]);
  const countryLabel = (key: string) =>
    ['crypto', 'cash', 'other', 'unknown'].includes(key) ? t(`portfolio.exposure_${key}`) : (regions?.of(key) ?? key);

  // A grelha: um ano por linha, os 12 meses e o ano
  const grid = useMemo(() => {
    if (!data) return [];
    const byMonth = new Map(data.months.map((row) => [row.period, row.pct]));
    const byYear = new Map(data.years.map((row) => [row.period, row.pct]));
    return [...byYear.keys()]
      .sort((a, b) => b.localeCompare(a))
      .map((year) => ({
        year,
        months: MONTHS.map((month) => byMonth.get(`${year}-${month}`)),
        total: byYear.get(year) ?? null,
      }));
  }, [data]);
  const heat = (pct: number | null | undefined): CSSProperties | undefined =>
    pct === null || pct === undefined || pct === 0
      ? undefined
      : ({ '--portfolio-heat': `${Math.round(Math.min(Math.abs(pct) / HEAT_FULL_PCT, 1) * 40)}%` } as CSSProperties);

  if (error && !data)
    return (
      <div className="Card Empty_State">
        <span className="Empty_State_Title">{t('portfolio.loadFailed')}</span>
        <button type="button" className="Portfolio_Link" onClick={retry}>
          {t('portfolio.retry')}
        </button>
      </div>
    );
  if (!data) return <span className="Earnings_Message">{t('common.loading')}</span>;
  if (!data.months.length)
    return (
      <div className="Card Empty_State">
        <span className="Empty_State_Title">{t('portfolio.emptyTitle')}</span>
        <span className="Empty_State_Text">{t('portfolio.emptyText')}</span>
      </div>
    );

  const drawdown = data.drawdown;
  const worst = drawdown.max;
  const over = data.exposure.holdings.filter((holding) => holding.pct > limit);
  const exposureList = (title: string, groups: Exposure_Group[], label: (key: string) => string) => (
    <div className="Portfolio_Exposure">
      <span className="Portfolio_Exposure_Title">{title}</span>
      {groups.map((group) => (
        <div key={group.key} className="Portfolio_Exposure_Row">
          <span className="Portfolio_Exposure_Label">{label(group.key)}</span>
          <span className="Portfolio_Exposure_Bar" aria-hidden="true">
            <span style={{ width: `${Math.max(group.pct, 1)}%` }} />
          </span>
          <span className="Portfolio_Exposure_Value Num">{f.share(group.pct)}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div className={`Earnings Portfolio_Insight${stale ? ' Portfolio_Changing' : ''}`}>
      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('portfolio.monthlyReturns')}</span>
            <span className="Card_Subtitle">{t('portfolio.monthlyReturnsHint')}</span>
          </div>
        </div>
        <div className="Earnings_Body">
          <div className="Table_Wrap">
            <table className="Table Portfolio_Heat_Table">
              <thead>
                <tr>
                  <th />
                  {MONTHS.map((month) => (
                    <th key={month} className="Right">
                      {f.shortMonth(`2026-${month}`)}
                    </th>
                  ))}
                  <th className="Right">{t('portfolio.yearColumn')}</th>
                </tr>
              </thead>
              <tbody>
                {grid.map((row) => (
                  <tr key={row.year}>
                    <th scope="row" className="Num">
                      {row.year}
                    </th>
                    {row.months.map((pct, index) => (
                      <td
                        key={MONTHS[index]}
                        className={`Right Num Portfolio_Heat ${pct ? (pct > 0 ? 'Portfolio_Heat_Up' : 'Portfolio_Heat_Down') : 'Portfolio_Heat_Zero'}`}
                        style={heat(pct)}
                      >
                        {pct === undefined || pct === null ? '' : f.change(pct)}
                      </td>
                    ))}
                    <td className={`Right Num Portfolio_Heat_Total ${f.tone(row.total)}`}>{f.change(row.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('portfolio.drawdownTitle')}</span>
            <span className="Card_Subtitle">{t('portfolio.drawdownHint')}</span>
          </div>
        </div>
        <div className="Portfolio_Drawdown">
          <div className="Portfolio_Drawdown_Facts">
            <div className="Portfolio_Fact">
              <span className="Portfolio_Stat_Label">{t('portfolio.drawdownMax')}</span>
              <span className={`Portfolio_Stat_Value Num ${f.tone(worst?.pct)}`}>
                {worst ? f.change(worst.pct) : '—'}
              </span>
              {worst && (
                <span className="Portfolio_Stat_Sub">
                  {t('portfolio.drawdownFromTo', { from: f.day(worst.peakDate), to: f.day(worst.troughDate) })}
                </span>
              )}
            </div>
            <div className="Portfolio_Fact">
              <span className="Portfolio_Stat_Label">{t('portfolio.drawdownRecovery')}</span>
              <span className="Portfolio_Stat_Value Num">
                {!worst
                  ? '—'
                  : worst.recoveryDays === null
                    ? t('portfolio.drawdownNotYet')
                    : t('portfolio.days', { count: worst.recoveryDays })}
              </span>
              {worst?.recoveredDate && <span className="Portfolio_Stat_Sub">{f.day(worst.recoveredDate)}</span>}
            </div>
            <div className="Portfolio_Fact">
              <span className="Portfolio_Stat_Label">{t('portfolio.drawdownNow')}</span>
              <span className={`Portfolio_Stat_Value Num ${f.tone(drawdown.current)}`}>
                {drawdown.current ? f.change(drawdown.current) : t('portfolio.drawdownAtPeak')}
              </span>
            </div>
          </div>
          <div className="Portfolio_Drawdown_Chart">
            <Portfolio_Chart
              days={drawdown.series.map((point) => point.date)}
              series={[
                {
                  id: 'drawdown',
                  name: t('portfolio.drawdownSeries'),
                  values: drawdown.series.map((point) => point.pct),
                  colorToken: 'portfolio-drawdown-line',
                },
              ]}
              format={(value) => f.change(value)}
              compact={(value) => f.change(value)}
              beginAtZero={false}
              dateLabel={(ms) => f.day(new Date(ms).toISOString())}
              axisLabel={(ms) => f.month(new Date(ms).toISOString().slice(0, 7))}
            />
          </div>
        </div>
      </div>

      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('portfolio.exposureTitle')}</span>
            <span className="Card_Subtitle">
              {t('portfolio.exposureHint', { value: f.money(data.exposure.total) })}
            </span>
          </div>
        </div>
        <div className="Portfolio_Exposures">
          {exposureList(t('portfolio.exposureCurrency'), data.exposure.byCurrency, (key) => key)}
          {exposureList(t('portfolio.exposureCountry'), data.exposure.byCountry, countryLabel)}
          {exposureList(t('portfolio.exposureType'), data.exposure.byCategory, (key) =>
            t(`portfolio.allocation_${key}`),
          )}
        </div>
      </div>

      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('portfolio.concentrationTitle')}</span>
            <span className="Card_Subtitle">
              {over.length
                ? t('portfolio.concentrationOver', { count: over.length, limit: f.share(limit) })
                : t('portfolio.concentrationOk', { limit: f.share(limit) })}
            </span>
          </div>
          <div className="Tabs" role="tablist" aria-label={t('portfolio.concentrationLimit')}>
            {LIMITS.map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={limit === option}
                className={limit === option ? 'Active' : ''}
                onClick={() => chooseLimit(option)}
              >
                {`${option}%`}
              </button>
            ))}
          </div>
        </div>
        <div className="Earnings_Body">
          <div className="Table_Wrap">
            <table className="Table">
              <thead>
                <tr>
                  <th>{t('portfolio.assetColumnTicker')}</th>
                  <th>{t('portfolio.filterType')}</th>
                  <th className="Right">{t('portfolio.value')}</th>
                  <th className="Right">{t('portfolio.weight')}</th>
                </tr>
              </thead>
              <tbody>
                {data.exposure.holdings.map((holding) => {
                  const link = !holding.id.startsWith('cash:');
                  return (
                    <tr
                      key={holding.id}
                      className={link ? 'Clickable' : undefined}
                      onClick={link ? () => navigate(`/Portefolio/ativo/${holding.id}`) : undefined}
                    >
                      <td>
                        <span className="Earnings_Strong">{holding.name}</span>
                        {holding.ticker && <span className="Portfolio_Muted"> · {holding.ticker}</span>}
                      </td>
                      <td>{t(`portfolio.allocation_${holding.category}`)}</td>
                      <td className="Right Num">{f.money(holding.value)}</td>
                      <td className={`Right Num${holding.pct > limit ? ' Portfolio_Over' : ''}`}>
                        {f.share(holding.pct)}
                        {holding.pct > limit && <span className="Earnings_Sub">{t('portfolio.overLimit')}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Portfolio_Analysis;
