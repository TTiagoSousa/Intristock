import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createLineChart } from 'openchartscandle/line';
import type { LineTheme } from 'openchartscandle/line';
import 'openchartscandle/style.css';
import { useTheme } from '../../../../Contexts/ThemeContext';
import type { Run_Overview } from '../../../../Hooks/Trading/simulationRun';
import Factsheet_Help from './Factsheet_Help';
import { resolveColor } from './factsheetFormat';

type Equity = NonNullable<Run_Overview['equity']>;
type Range = '6m' | '1y' | '3y' | 'all';

interface Props {
  equity: Equity;
  // "USDT", "USDC"… (o título) e como se escreve um valor ("28 460 $")
  quote: string;
  format: (value: number) => string;
  language: string;
  ticker: string;
}

const DAY_MS = 86_400_000;
// Os dias de cada período; o "Tudo" não corta
const RANGE_DAYS: Record<Exclude<Range, 'all'>, number> = { '6m': 182, '1y': 365, '3y': 1095 };
const RANGES: Range[] = ['6m', '1y', '3y', 'all'];

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char);

/**
 * Visão geral → o capital da estratégia contra o do buy & hold (o inicial e cada depósito
 * comprados no ativo), um ponto por semana, da coluna `overview.equity`. Em escala
 * logarítmica quando os valores são todos positivos; o período corta só no ecrã.
 */
const Overview_Equity = ({ equity, quote, format, language, ticker }: Props) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<Range>('all');

  const first = equity.t[0];
  const last = equity.t[equity.t.length - 1];
  // Só os períodos mais curtos do que a simulação (o "Tudo" fica sempre)
  const ranges = RANGES.filter((option) => option === 'all' || RANGE_DAYS[option] * DAY_MS < last - first);
  const from = range === 'all' ? first : last - RANGE_DAYS[range] * DAY_MS;
  const start = Math.max(
    0,
    equity.t.findIndex((time) => time >= from),
  );
  const visible = useMemo(
    () => ({
      t: equity.t.slice(start),
      strategy: equity.strategy.slice(start),
      buyHold: equity.buyHold.slice(start),
    }),
    [equity, start],
  );
  const log = visible.strategy.every((value) => value > 0) && visible.buyHold.every((value) => value > 0);
  const end = visible.t.length - 1;

  const latest = useRef({ format, language, t });
  useEffect(() => {
    latest.current = { format, language, t };
  });
  const dataKey = JSON.stringify(visible);

  useEffect(() => {
    const element = ref.current;
    if (!element || visible.t.length < 2) return;
    let chart: { destroy: () => void } | null = null;
    // Na frame seguinte: o data-theme do <html> muda depois deste efeito
    const frame = requestAnimationFrame(() => {
      const token = (key: string) => resolveColor(element, `var(--${key})`);
      const look: Partial<LineTheme> = {
        background: 'transparent',
        text: token('run-overview-chart-text'),
        muted: token('run-overview-chart-muted'),
        grid: token('run-overview-chart-grid'),
        axis: token('run-overview-chart-axis'),
        crosshair: token('run-overview-chart-muted'),
        tooltipBg: token('run-overview-tooltip-background'),
        tooltipText: token('run-overview-tooltip-text'),
        tooltipBorder: token('run-overview-tooltip-border'),
        font: getComputedStyle(document.body).fontFamily,
      };
      const compact = new Intl.NumberFormat(latest.current.language, { notation: 'compact', maximumFractionDigits: 1 });
      const month = new Intl.DateTimeFormat(latest.current.language, {
        month: 'short',
        year: '2-digit',
        timeZone: 'UTC',
      });
      const week = new Intl.DateTimeFormat(latest.current.language, { dateStyle: 'medium', timeZone: 'UTC' });
      const toMs = (x: number) => (x < 1e11 ? x * 1000 : x);
      const values = [...visible.strategy, ...visible.buyHold];
      const low = Math.min(...values);
      const high = Math.max(...values);
      const { t: translate } = latest.current;

      chart = createLineChart(element, {
        xType: 'time',
        curve: 'linear',
        padding: 4,
        theme: look,
        series: [
          {
            id: 'strategy',
            name: translate('trading.overviewEquityStrategy'),
            color: token('run-overview-equity-strategy'),
            width: 2,
            area: { opacity: 0.1 },
            data: visible.t.map((x, index) => ({ x, y: visible.strategy[index] })),
          },
          {
            id: 'buyHold',
            name: translate('trading.overviewEquityBuyHold'),
            color: token('run-overview-equity-buy-hold'),
            width: 1.5,
            dash: [5, 4],
            data: visible.t.map((x, index) => ({ x, y: visible.buyHold[index] })),
          },
        ],
        legend: { show: false },
        // O eixo justo aos valores à vista (em log, sem saltar para a década de baixo e a de cima)
        yAxis: {
          grid: true,
          log: log || undefined,
          min: log ? low * 0.95 : undefined,
          max: log ? high * 1.05 : undefined,
          format: (value) => compact.format(value),
        },
        xAxis: { grid: false, format: (x) => month.format(new Date(toMs(x))) },
        crosshair: { show: true },
        tooltip: {
          mode: 'shared',
          formatter: (ctx) => {
            const rows = ctx.points
              .map(
                (point) =>
                  `<div class="LC_Tooltip_Row"><span style="color:${point.color}">●</span> ${escape(point.series.name)}: ` +
                  `<strong>${escape(latest.current.format(point.y))}</strong></div>`,
              )
              .join('');
            const label = latest.current.t('trading.overviewEquityWeek', { date: week.format(new Date(toMs(ctx.x))) });
            return `<div class="LC_Tooltip"><span class="LC_Tooltip_Label">${escape(label)}</span>${rows}</div>`;
          },
        },
        animation: false,
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      chart?.destroy();
    };
    // O gráfico refaz-se com os dados, a escala e o tema
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataKey, log, theme]);

  return (
    <section className="Factsheet_Panel Overview_Section">
      <div className="Factsheet_Panel_Header Overview_Equity_Header">
        <div className="Overview_Section_Heading">
          <h3 className="Factsheet_Panel_Title Overview_Section_Title">
            {t('trading.overviewEquityTitle', { quote })}
            <Factsheet_Help text={t('trading.overviewEquityHelp', { ticker })} />
          </h3>
          <p className="Factsheet_Panel_Note Overview_Section_Note">
            {t(log ? 'trading.overviewEquityNoteLog' : 'trading.overviewEquityNote')}
          </p>
        </div>
        {ranges.length > 1 && (
          <div className="Tabs" role="tablist" aria-label={t('trading.overviewEquityRange')}>
            {ranges.map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={range === option}
                className={range === option ? 'Active' : ''}
                onClick={() => setRange(option)}
              >
                {t(`trading.overviewEquityRange_${option}`)}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="Overview_Equity_Body">
        <div className="Overview_Equity_Legend">
          <span className="Overview_Equity_Item">
            <span className="Overview_Equity_Swatch Strategy" aria-hidden="true" />
            {t('trading.overviewEquityStrategy')}
            <strong>{format(visible.strategy[end])}</strong>
          </span>
          <span className="Overview_Equity_Item">
            <span className="Overview_Equity_Swatch Buy_Hold" aria-hidden="true" />
            {t('trading.overviewEquityBuyHold')}
            <strong>{format(visible.buyHold[end])}</strong>
          </span>
        </div>
        <div className="Overview_Equity_Chart" ref={ref} />
      </div>
    </section>
  );
};

export default Overview_Equity;
