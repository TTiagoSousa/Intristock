import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createHeatmapChart } from 'openchartscandle/heatmap';
import type { HeatmapCell, HeatmapTheme } from 'openchartscandle/heatmap';
import 'openchartscandle/style.css';
import { useTheme } from '../../../../Contexts/ThemeContext';
import type { Hour_Map_Cell, Run_Hour_Map } from '../../../../Hooks/Trading/simulationRun';
import Factsheet_Help from './Factsheet_Help';
import { hourLabel, resolveColor } from './factsheetFormat';

type Metric = 'pnl' | 'win' | 'stops' | 'trades';
export type Hour_Mode = 'entry' | 'exit';
type Mode = Hour_Mode;
// Uma célula como vai para a biblioteca: os trades e o total seguem para o tooltip
type Map_Datum = {
  x: number;
  y: number;
  value: number | null;
  trades: number;
  total?: boolean;
  color?: string;
};

interface Props {
  hourMap: Run_Hour_Map;
  // "$" ou a cotada
  unit: string;
  language: string;
  // A hora usada (a entrada ou a saída), partilhada com as tabelas por baixo
  mode: Hour_Mode;
  onModeChange: (mode: Hour_Mode) => void;
}

const METRICS: Metric[] = ['pnl', 'win', 'stops', 'trades'];
const MODES: Mode[] = ['entry', 'exit'];
const HOURS = 24;
// A coluna do total de cada dia, a seguir às 24 horas
const TOTAL = HOURS;
// Quanto da cor fica numa célula esbatida (o resto é a cor das vazias)
const FADE_PCT = 35;
// Uma segunda-feira qualquer (UTC), para os nomes dos dias na língua do ecrã
const MONDAY_MS = Date.UTC(2024, 0, 1);

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char);

const valueOf = (cell: Hour_Map_Cell, metric: Metric) => (metric === 'trades' ? cell.n : cell[metric]);

const weekdays = (language: string, weekday: 'short' | 'long') => {
  const format = new Intl.DateTimeFormat(language, { weekday, timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, day) => format.format(new Date(MONDAY_MS + day * 86_400_000)));
};

/**
 * Horários → Hora × dia: os 7 dias × 24 horas (hora de Lisboa) dos trades fechados, da coluna
 * `hourMap`. Escolhe-se a métrica (P&L médio, win rate, % de stops, trades) e se conta a hora
 * de entrada ou a de saída; as células com menos de `minTrades` ficam esbatidas e a última
 * coluna é o total de cada dia. O simulador já fez as contas: aqui só a escala e as cores.
 */
const Hour_Map = ({ hourMap, unit, language, mode, onModeChange }: Props) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const [metric, setMetric] = useState<Metric>('pnl');

  const latest = useRef({ t, unit, language });
  useEffect(() => {
    latest.current = { t, unit, language };
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let chart: ReturnType<typeof createHeatmapChart> | null = null;
    let cleanup = () => {};
    // Na frame seguinte: o data-theme do <html> muda depois deste efeito
    const frame = requestAnimationFrame(() => {
      const { t: translate, unit: money, language: lang } = latest.current;
      const token = (key: string) => resolveColor(element, `var(--run-hour-map-${key})`);
      const grid = hourMap[mode];
      const min = hourMap.minTrades;
      const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
      const format = (value: number) => {
        if (metric === 'pnl') return `${value > 0 ? '+' : ''}${number.format(value)} ${money}`;
        if (metric === 'trades') return number.format(value);
        return `${number.format(value)}%`;
      };
      const short = weekdays(lang, 'short');
      const long = weekdays(lang, 'long');

      // A escala: divergente no P&L (centro em 0) e na win rate (centro em 50), a partir de 0 no resto
      const values = grid.cells.flatMap((row) => row.flatMap((cell) => (cell ? [valueOf(cell, metric)] : [])));
      const top = Math.max(0, ...values.map(Math.abs));
      const scale =
        metric === 'pnl'
          ? { min: -top || -1, max: top || 1, colors: [token('loss'), token('neutral'), token('gain')] }
          : metric === 'win'
            ? { min: 0, max: 100, colors: [token('loss'), token('neutral'), token('gain')] }
            : {
                min: 0,
                max: top || 1,
                colors: [token('neutral'), token(metric === 'stops' ? 'stops' : 'count')],
              };
      const ends: Record<Metric, [string, string]> = {
        pnl: [translate('trading.hourMapLow_pnl'), translate('trading.hourMapHigh_pnl')],
        win: [translate('trading.hourMapLow_win'), translate('trading.hourMapHigh_win')],
        stops: [translate('trading.hourMapLow_stops'), translate('trading.hourMapHigh_stops')],
        trades: [translate('trading.hourMapLow_trades'), translate('trading.hourMapHigh_trades')],
      };

      const cellData = (): Map_Datum[] =>
        grid.cells.flatMap((row, day) =>
          row.map((cell, hour) => ({
            x: hour,
            y: day,
            value: cell ? valueOf(cell, metric) : null,
            trades: cell?.n ?? 0,
          })),
        );
      const totals: Map_Datum[] = grid.days.map((cell, day) => ({
        x: TOTAL,
        y: day,
        value: cell ? valueOf(cell, metric) : null,
        trades: cell?.n ?? 0,
        total: true,
        color: cell ? token('total') : undefined,
      }));
      const visualMap = {
        ...scale,
        position: 'bottom' as const,
        title: `${ends[metric][0]} · ${ends[metric][1]}`,
        format,
      };
      const look: Partial<HeatmapTheme> = {
        background: 'transparent',
        text: token('text'),
        muted: token('muted'),
        axis: token('axis'),
        cell: token('empty'),
        emphasis: token('veil'),
        tooltipBg: token('tooltip-background'),
        tooltipText: token('tooltip-text'),
        tooltipBorder: token('tooltip-border'),
        font: getComputedStyle(document.body).fontFamily,
      };

      chart = createHeatmapChart(element, {
        xAxis: {
          data: [...Array.from({ length: HOURS }, (_, hour) => hourLabel(hour)), translate('trading.hourMapTotal')],
          rotate: 0,
          fontSize: 10,
        },
        // A segunda em cima
        yAxis: { data: short, inverse: true, fontSize: 10 },
        data: [...cellData(), ...totals],
        visualMap,
        cell: { gap: 2, radius: 2, emptyColor: token('empty') },
        // Os números das células no tamanho do texto pequeno do site
        label: { format: (value) => format(value), fontSize: 10 },
        // Só a célula do rato fica marcada; as outras continuam à vista
        emphasis: 'cell',
        valueFormatter: format,
        padding: 4,
        theme: look,
        tooltip: {
          formatter: (cell: HeatmapCell) => {
            const datum = cell.datum as Map_Datum | null;
            const count = datum?.trades ?? 0;
            const when = datum?.total
              ? translate('trading.hourMapTooltipDay', { day: long[cell.y] })
              : translate('trading.hourMapTooltipCell', {
                  day: long[cell.y],
                  hour: `${hourLabel(cell.x)}–${hourLabel((cell.x + 1) % HOURS)}`,
                });
            const value =
              cell.value == null
                ? translate('trading.hourMapTooltipEmpty')
                : `${escape(translate(`trading.hourMapMetric_${metric}`))}: <strong>${escape(format(cell.value))}</strong>`;
            const trades = translate('trading.hourMapTooltipTrades', { count });
            const few =
              !datum?.total && count > 0 && count < min
                ? `<div>${escape(translate('trading.hourMapTooltipFew', { count: min }))}</div>`
                : '';
            return `<div><strong>${escape(when)}</strong></div><div>${value}</div><div>${escape(trades)}</div>${few}`;
          },
        },
      });

      // As células com poucos trades: a cor da escala esbatida para a das vazias (pouco fiável).
      // A biblioteca não filtra as células com cor própria (estas e o total), por isso o intervalo
      // das pegas da legenda aplica-se aqui: o que fica fora passa a vazio.
      const emptyColor = token('empty');
      const build = (range: [number, number] | null) => {
        const outside = (value: number | null) =>
          value != null && range != null && (value < range[0] || value > range[1]);
        const faded = cellData().map((cell): Map_Datum => {
          if (cell.value == null || cell.trades >= min || !chart) return cell;
          if (outside(cell.value)) return { ...cell, value: null };
          const color = resolveColor(
            element,
            `color-mix(in srgb, ${chart.colorOf(cell.value)} ${FADE_PCT}%, ${emptyColor})`,
          );
          return { ...cell, color };
        });
        // O total dos trades é uma soma, noutra escala: fica sempre
        const days = totals.map((cell) =>
          metric !== 'trades' && outside(cell.value) ? { ...cell, value: null, color: undefined } : cell,
        );
        return [...faded, ...days];
      };
      chart.setData(build(null), true);

      // O intervalo das pegas, lido de onde a biblioteca as põe (a % ao longo da barra)
      let applied = '';
      const readRange = (): [number, number] | null => {
        const handles = [...element.querySelectorAll<HTMLElement>('.hm-vm__handle')];
        if (handles.length !== 2) return null;
        const at = (handle: HTMLElement) => parseFloat(handle.style.left || handle.style.bottom) / 100;
        const [low, high] = handles.map(at).sort((a, b) => a - b);
        if (!(low > 0.001) && !(high < 0.999)) return null;
        const span = scale.max - scale.min;
        return [scale.min + low * span, scale.min + high * span];
      };
      let pending = 0;
      const onLegend = (event: PointerEvent) => {
        if (!(event.target as HTMLElement | null)?.closest('.hm-vm')) return;
        if (event.type === 'pointermove' && !event.buttons) return;
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(() => {
          const range = readRange();
          const key = JSON.stringify(range);
          if (!chart || key === applied) return;
          applied = key;
          chart.setOptions({ visualMap: { ...visualMap, range: range ?? undefined }, data: build(range) });
        });
      };
      element.addEventListener('pointermove', onLegend);
      element.addEventListener('pointerup', onLegend);
      cleanup = () => {
        cancelAnimationFrame(pending);
        element.removeEventListener('pointermove', onLegend);
        element.removeEventListener('pointerup', onLegend);
      };
    });
    return () => {
      cancelAnimationFrame(frame);
      cleanup();
      chart?.destroy();
    };
  }, [hourMap, metric, mode, theme]);

  const unitLabel = metric === 'pnl' ? unit : '';

  return (
    <section className="Factsheet_Panel Overview_Section Hour_Map">
      <div className="Factsheet_Panel_Header Hour_Map_Header">
        <div className="Overview_Section_Heading">
          <h3 className="Factsheet_Panel_Title Overview_Section_Title">
            {t('trading.hourMapTitle')}
            <Factsheet_Help text={t('trading.hourMapHelp')} />
          </h3>
          <p className="Factsheet_Panel_Note Overview_Section_Note">
            {t('trading.hourMapNote', {
              metric: t(`trading.hourMapNote_${metric}`, { unit: unitLabel }),
              hour: t(`trading.hourMapNoteHour_${mode}`),
              count: hourMap.minTrades,
            })}
          </p>
        </div>
        <div className="Hour_Map_Controls">
          <div className="Tabs" role="tablist" aria-label={t('trading.hourMapModes')}>
            {MODES.map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={mode === option}
                className={mode === option ? 'Active' : ''}
                onClick={() => onModeChange(option)}
              >
                {t(`trading.hourMapMode_${option}`)}
              </button>
            ))}
          </div>
          <div className="Tabs" role="tablist" aria-label={t('trading.hourMapMetrics')}>
            {METRICS.map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={metric === option}
                className={metric === option ? 'Active' : ''}
                onClick={() => setMetric(option)}
              >
                {t(`trading.hourMapMetric_${option}`)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="Hour_Map_Chart" ref={ref} />
    </section>
  );
};

export default Hour_Map;
