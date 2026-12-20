import { useEffect, useRef } from 'react';
import { createLineChart } from 'openchartscandle/line';
import type { LineTheme } from 'openchartscandle/line';
import 'openchartscandle/style.css';
import { useTheme } from '../../../../Contexts/ThemeContext';
import type { Overview_Series } from '../../../../Hooks/Trading/simulationRun';
import type { Tone } from './Factsheet_Card';
import { resolveColor } from './factsheetFormat';

interface Props {
  series: Overview_Series;
  // O nome no tooltip (o do cartão)
  name: string;
  // Verde a ganhar, vermelho a perder, azul nas bases (sem sinal)
  tone?: Tone;
  format: (value: number) => string;
  formatTime: (ms: number) => string;
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char);

/**
 * A mini-linha de um cartão da Visão geral (o `sparkline` da `openchartscandle`: sem
 * eixos nem grelha). Os pontos vêm já do simulador; refaz-se com os dados ou o tema.
 */
const Overview_Sparkline = ({ series, name, tone = '', format, formatTime }: Props) => {
  const { theme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef({ format, formatTime, name });
  useEffect(() => {
    latest.current = { format, formatTime, name };
  });
  const dataKey = JSON.stringify(series);

  useEffect(() => {
    const element = ref.current;
    if (!element || series.t.length < 2) return;
    let chart: { destroy: () => void } | null = null;
    // Na frame seguinte: o data-theme do <html> muda depois deste efeito
    const frame = requestAnimationFrame(() => {
      const token = (key: string) => resolveColor(element, `var(--${key})`);
      const color = token(
        tone === 'Positive'
          ? 'run-overview-line-positive'
          : tone === 'Negative'
            ? 'run-overview-line-negative'
            : 'run-overview-line',
      );
      chart = createLineChart(element, {
        sparkline: true,
        xType: 'time',
        background: 'transparent',
        padding: 2,
        curve: 'linear',
        theme: {
          tooltipBg: token('run-overview-tooltip-background'),
          tooltipText: token('run-overview-tooltip-text'),
          tooltipBorder: token('run-overview-tooltip-border'),
          font: getComputedStyle(document.body).fontFamily,
        } as Partial<LineTheme>,
        series: [
          {
            name,
            color,
            width: 1.5,
            area: { opacity: 0.12 },
            data: series.t.map((x, index) => ({ x, y: series.v[index] })),
          },
        ],
        tooltip: {
          show: true,
          formatter: (ctx) => {
            const value = ctx.points[0]?.y;
            if (value == null) return '';
            // O x vem em segundos nos gráficos de tempo
            const ms = ctx.x < 1e11 ? ctx.x * 1000 : ctx.x;
            const { format: formatValue, formatTime: formatMs } = latest.current;
            return (
              `<div class="LC_Tooltip"><span class="LC_Tooltip_Label">${escape(formatMs(ms))}</span>` +
              `<div class="LC_Tooltip_Row"><span class="LC_Tooltip_Value">${escape(formatValue(value))}</span></div></div>`
            );
          },
        },
        animation: false,
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      chart?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataKey, theme, tone]);

  return <div className="Overview_Sparkline" ref={ref} aria-hidden="true" />;
};

export default Overview_Sparkline;
