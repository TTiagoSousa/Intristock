import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { createHeatmapChart } from 'openchartscandle/heatmap';
import type { HeatmapCell, HeatmapTheme } from 'openchartscandle/heatmap';
import 'openchartscandle/style.css';
import { useTheme } from '../../../../Contexts/ThemeContext';
import type { Hour_Block_Cell, Run_Hour_By_Entry } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import { EVERY_OTHER_HOUR, seriesOf, useHourFormat, weekdayNames } from './hourTabFormat';
import type { Hour_Build } from './Hour_Panel';
import { hourLabel, resolveColor } from './factsheetFormat';

interface Props {
  hourByEntry: Run_Hour_By_Entry;
  unit: string;
  language: string;
}

type Entry = Run_Hour_By_Entry['entries'][number];
type Block_Datum = { x: number; y: number; value: number | null; cell: Hour_Block_Cell | null; color?: string };

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char);

// A faixa do horário: a cor por cima das barras quase transparente, e a borda
const BAND_FILL = 0.1;
const BAND_EDGE = 0.45;

// Quanto da cor fica numa célula com poucos trades (o resto é a cor das vazias)
const FADE_PCT = 35;

// As sequências seguidas de uma lista ordenada: [7, 8, 9, 12] → [[7, 9], [12, 12]]
const runs = (values: number[]) =>
  values.reduce<[number, number][]>((list, value) => {
    const last = list[list.length - 1];
    if (last && value === last[1] + 1) last[1] = value;
    else list.push([value, value]);
    return list;
  }, []);

// «Seg–Sex · 07h–21h» (as horas até ao fim da última); nulo sem horário
const scheduleLabel = (entry: Entry, language: string) => {
  if (!entry.hours || !entry.days) return null;
  const names = weekdayNames(language, 'short');
  const days =
    entry.days.length === 7
      ? null
      : runs(entry.days)
          .map(([from, to]) => (from === to ? names[from] : `${names[from]}–${names[to]}`))
          .join(', ');
  const hours =
    entry.hours.length === 24
      ? null
      : runs(entry.hours)
          .map(([from, to]) => `${hourLabel(from)}–${hourLabel((to + 1) % 24)}`)
          .join(', ');
  return [days, hours].filter(Boolean).join(' · ') || null;
};

// O mapa entrada × bloco de 4 horas: a cor é a expectancy em R, o texto os trades e a win rate
const Block_Map = ({ data, t, language }: { data: Run_Hour_By_Entry; t: TFunction; language: string }) => {
  const { theme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const format = useHourFormat('', language, data.entries);
  const latest = useRef({ data, t, format });
  useEffect(() => {
    latest.current = { data, t, format };
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let chart: ReturnType<typeof createHeatmapChart> | null = null;
    const frame = requestAnimationFrame(() => {
      const { data: block, t: translate, format: fmt } = latest.current;
      const token = (key: string) => resolveColor(element, `var(--run-hours-${key})`);
      const count = block.blockHours;
      const columns = Array.from(
        { length: 24 / count },
        (_, index) => `${hourLabel(index * count)}–${hourLabel(index * count + count - 1)}`,
      );
      const cells: Block_Datum[] = block.entries.flatMap((entry, y) =>
        entry.blocks.map((cell, x) => ({ x, y, value: cell?.r ?? null, cell })),
      );
      const top = Math.max(0, ...cells.map((cell) => Math.abs(cell.value ?? 0)));
      const look: Partial<HeatmapTheme> = {
        background: 'transparent',
        text: token('text'),
        muted: token('muted'),
        axis: token('axis'),
        cell: token('heat-empty'),
        tooltipBg: token('tooltip-background'),
        tooltipText: token('tooltip-text'),
        tooltipBorder: token('tooltip-border'),
        font: getComputedStyle(document.body).fontFamily,
      };
      const label = (cell: Hour_Block_Cell | null) =>
        cell ? `${fmt.number.format(cell.n)} · ${fmt.pct(cell.win)}` : '';
      chart = createHeatmapChart(element, {
        xAxis: { data: columns, rotate: 0, fontSize: 10 },
        yAxis: { data: block.entries.map((entry) => fmt.entryName(entry.rule)), inverse: true, fontSize: 10 },
        data: cells,
        visualMap: {
          min: -top || -1,
          max: top || 1,
          colors: [token('loss'), token('heat-neutral'), token('gain')],
          position: 'bottom',
          title: translate('trading.hourByEntryHeatScale'),
          format: (value) => fmt.rValue(value),
        },
        cell: { gap: 2, radius: 2, emptyColor: token('heat-empty') },
        label: {
          show: true,
          format: (_value, cell) => label((cell.datum as Block_Datum | null)?.cell ?? null),
          fontSize: 10,
        },
        emphasis: 'cell',
        valueFormatter: (value) => fmt.rValue(value),
        padding: 4,
        theme: look,
        tooltip: {
          formatter: (cell: HeatmapCell) => {
            const datum = (cell.datum as Block_Datum | null)?.cell;
            const head = `<div><strong>${escape(`${cell.yName} · ${cell.xName}`)}</strong></div>`;
            if (!datum) return `${head}<div>${translate('trading.hourMapTooltipEmpty')}</div>`;
            const few =
              datum.n < block.minTrades
                ? `<div>${translate('trading.hourMapTooltipFew', { count: block.minTrades })}</div>`
                : '';
            return `${head}<div>${translate('trading.hourMapTooltipTrades', { count: datum.n })}</div><div>${translate('trading.hourEntryCol_win')}: <strong>${fmt.pct(datum.win)}</strong></div><div>${translate('trading.hourSeasonCol_r')}: <strong>${fmt.rValue(datum.r)}</strong></div>${few}`;
          },
        },
      });
      // As células com poucos trades: a cor da escala esbatida para a das vazias
      const empty = token('heat-empty');
      chart.setData(
        cells.map((cell) =>
          cell.cell && cell.value != null && cell.cell.n < block.minTrades && chart
            ? {
                ...cell,
                color: resolveColor(element, `color-mix(in srgb, ${chart.colorOf(cell.value)} ${FADE_PCT}%, ${empty})`),
              }
            : cell,
        ),
        true,
      );
    });
    return () => {
      cancelAnimationFrame(frame);
      chart?.destroy();
    };
  }, [theme]);

  return (
    <div className="Hour_Block_Map" ref={ref} style={{ height: `${Math.max(160, data.entries.length * 44 + 90)}px` }} />
  );
};

/**
 * Horários → Por entrada, da coluna `hourByEntry`: um gráfico por entrada (os trades de cada hora
 * a que abriu: a ganhar, no stop ou noutra saída, com a faixa do horário em que pode entrar) e o
 * mapa entrada × bloco de 4 horas. Dois por linha; se ficarem em número ímpar, o último ocupa a
 * linha toda. O simulador já fez as contas.
 */
const Hour_By_Entry = ({ hourByEntry, unit, language }: Props) => {
  const { t } = useTranslation();
  const { entries } = hourByEntry;
  const format = useHourFormat(unit, language, entries);
  const count = (value: number) => format.number.format(value);
  const categories = Array.from({ length: 24 }, (_, hour) => hourLabel(hour));

  if (!entries.length) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const chartOf =
    (entry: Entry, index: number): Hour_Build =>
    (token) => {
      const allowed = new Set(entry.hours ?? []);
      return {
        categories,
        stacked: true,
        categoryAxis: EVERY_OTHER_HOUR,
        legend: { show: true, position: 'top', align: 'start', marker: 'circle', interactive: true },
        series: [
          {
            id: 'win',
            name: t('trading.hourByEntryWin'),
            stack: 'trades',
            color: token(`series-${seriesOf(index)}`),
            data: entry.byHour.map((row) => row.win || null),
          },
          {
            id: 'stop',
            name: t('trading.hourByEntryStop'),
            stack: 'trades',
            color: token('stop'),
            data: entry.byHour.map((row) => row.stop || null),
          },
          {
            id: 'other',
            name: t('trading.hourByEntryOther'),
            stack: 'trades',
            color: token('other'),
            data: entry.byHour.map((row) => row.other || null),
          },
        ],
        valueFormatter: count,
        valueAxis: { min: 0, format: count },
        // A faixa das horas em que a entrada pode entrar, por trás das barras
        graphic: entry.hours
          ? (context, api) => {
              const step = api.vertical ? api.plot.w / 24 : api.plot.h / 24;
              context.save();
              for (const [from, to] of runs([...allowed].sort((a, b) => a - b))) {
                const start = api.category(from) - step / 2;
                const size = (to - from + 1) * step;
                const color = token('band');
                context.fillStyle = color;
                context.strokeStyle = color;
                if (api.vertical) {
                  context.globalAlpha = BAND_FILL;
                  context.fillRect(start, api.plot.y, size, api.plot.h);
                  context.globalAlpha = BAND_EDGE;
                  context.strokeRect(start + 0.5, api.plot.y + 0.5, size - 1, api.plot.h - 1);
                } else {
                  context.globalAlpha = BAND_FILL;
                  context.fillRect(api.plot.x, start, api.plot.w, size);
                }
              }
              context.restore();
            }
          : undefined,
      };
    };

  const total = entries.length + 1;

  return (
    <div className="Hour_Tab_Grid">
      {entries.map((entry, index) => {
        const schedule = scheduleLabel(entry, language);
        const title = [format.entryName(entry.rule), schedule].filter(Boolean).join(' · ');
        const note = t('trading.hourByEntryNote', {
          trades: count(entry.n),
          stops: count(entry.stops),
          side: t(`trading.hourByEntrySide_${entry.side ?? 'long'}`),
          price: t(`trading.hourByEntryPrice_${entry.price}`),
        });
        return (
          <Hour_Panel
            key={entry.rule}
            title={title}
            note={schedule ? `${note} · ${t('trading.hourByEntryBand')}` : note}
            help={t('trading.hourByEntryHelp')}
          >
            <Hour_Chart build={chartOf(entry, index)} />
          </Hour_Panel>
        );
      })}
      <Hour_Panel
        wide={total % 2 === 1}
        title={t('trading.hourByEntryHeatTitle', { hours: hourByEntry.blockHours })}
        note={t('trading.hourByEntryHeatNote', { count: hourByEntry.minTrades })}
        help={t('trading.hourByEntryHeatHelp')}
      >
        <Block_Map key={language} data={hourByEntry} t={t} language={language} />
      </Hour_Panel>
    </div>
  );
};

export default Hour_By_Entry;
