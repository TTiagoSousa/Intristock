import { useTranslation } from 'react-i18next';
import type { Hour_Entry_Row, Run_Hour_Entry } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Chart, Panel_Head } from './Hour_Panel';
import { EVERY_OTHER_HOUR, seriesOf } from './hourTabFormat';
import type { Hour_Build } from './Hour_Panel';
import { hourLabel } from './factsheetFormat';

interface Props {
  hourEntry: Run_Hour_Entry;
  // "$" ou a cotada
  unit: string;
  language: string;
  // O tempo gráfico da simulação (as velas da duração)
  timeframe: string;
}

// Quanto fica de uma barra com poucos trades (pouco fiável)
const FADED = 0.35;

type Build = Hour_Build;

// O gráfico da Hora de entrada: os tokens run-hour-entry-* e uma hora sim, outra não no eixo
const Hour_Entry_Chart = ({ build }: { build: Build }) => (
  <Hour_Chart
    build={(token) => ({ categoryAxis: EVERY_OTHER_HOUR, ...build(token) })}
    prefix="run-hour-entry"
    className="Hour_Entry_Chart"
  />
);

/**
 * Horários → Hora de entrada: os trades fechados pela hora (Lisboa) a que abriram, da coluna
 * `hourEntry`. Em cima, quatro gráficos (as entradas empilhadas por tipo, o P&L, a win rate
 * contra a média e a duração média); por baixo, a tabela de cada hora com a sessão e a entrada
 * mais frequente. O simulador já fez as contas: aqui só as cores e os formatos.
 */
const Hour_Entry = ({ hourEntry, unit, language, timeframe }: Props) => {
  const { t } = useTranslation();
  const { hours, entries, minTrades } = hourEntry;
  const categories = hours.map((row) => hourLabel(row.hour));
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // Com sinal e a moeda; o que arredonda a 0 fica sem sinal
  const signed = (value: number, format: Intl.NumberFormat) => {
    const digits = format.resolvedOptions().maximumFractionDigits ?? 0;
    const text = `${format.format(Math.abs(value))} ${unit}`;
    if (Number(value.toFixed(digits)) === 0) return text;
    return `${value > 0 ? '+' : '−'}${text}`;
  };
  const tone = (value: number | null) => (value == null || value === 0 ? '' : value > 0 ? 'Positive' : 'Negative');
  const entryName = (rule: number) =>
    entries.find((entry) => entry.rule === rule)?.name || t('trading.hourEntryEntry', { n: rule });
  const entryIndex = (rule: number) =>
    Math.max(
      0,
      entries.findIndex((entry) => entry.rule === rule),
    );
  const average = hourEntry.win;
  const valueOr = (row: Hour_Entry_Row, value: number | null) => (row.n ? value : null);

  if (!hourEntry.total) {
    return (
      <div className="Page_Card">
        <div className="Card_Body">
          <span className="Simulator_Hint">{t('trading.hourEntryEmpty')}</span>
        </div>
      </div>
    );
  }

  const countChart: Build = (token) => ({
    categories,
    stacked: true,
    legend: { show: true, position: 'top', align: 'start', marker: 'circle', interactive: true },
    series: entries.map((entry, index) => ({
      id: String(entry.rule),
      name: entryName(entry.rule),
      stack: 'entries',
      color: token(`series-${seriesOf(index)}`),
      data: hours.map((row) => row.byEntry[String(entry.rule)] ?? null),
    })),
    valueFormatter: (value) => number.format(value),
    valueAxis: { format: (value) => number.format(value) },
  });

  const pnlChart: Build = (token) => ({
    categories,
    series: [
      {
        name: t('trading.hourEntryCol_pnl'),
        data: hours.map((row) =>
          row.n && row.pnl != null
            ? {
                value: row.pnl,
                color: token(row.pnl >= 0 ? 'gain' : 'loss'),
                opacity: row.n < minTrades ? FADED : 1,
              }
            : null,
        ),
      },
    ],
    valueFormatter: (value) => signed(value, number),
    valueAxis: { format: (value) => number.format(value) },
  });

  const winChart: Build = (token) => ({
    categories,
    series: [
      {
        name: t('trading.hourEntryCol_win'),
        data: hours.map((row) =>
          row.n && row.win != null
            ? { value: row.win, color: token(average != null && row.win >= average ? 'gain' : 'loss') }
            : null,
        ),
      },
    ],
    annotations:
      average != null
        ? [{ value: average, color: token('average'), dash: [4, 4], label: t('trading.hourEntryAverage') }]
        : [],
    valueFormatter: (value) => `${number.format(value)}%`,
    valueAxis: { min: 0, format: (value) => `${number.format(value)}%` },
  });

  const barsChart: Build = (token) => ({
    categories,
    series: [
      {
        name: t('trading.hourEntryBars'),
        color: token('duration'),
        data: hours.map((row) => valueOr(row, row.bars)),
      },
    ],
    valueFormatter: (value) => decimal.format(value),
    valueAxis: { min: 0, format: (value) => number.format(value) },
  });

  return (
    <>
      <div className="Hour_Entry_Charts">
        <section className="Factsheet_Panel Overview_Section">
          <Panel_Head
            title={t('trading.hourEntryCountTitle')}
            note={t('trading.hourEntryCountNote')}
            help={t('trading.hourEntryCountHelp')}
          />
          <Hour_Entry_Chart build={countChart} />
        </section>
        <section className="Factsheet_Panel Overview_Section">
          <Panel_Head
            title={t('trading.hourEntryPnlTitle')}
            note={t('trading.hourEntryPnlNote', { count: minTrades })}
            help={t('trading.hourEntryPnlHelp')}
          />
          <Hour_Entry_Chart build={pnlChart} />
        </section>
        <section className="Factsheet_Panel Overview_Section">
          <Panel_Head
            title={t('trading.hourEntryWinTitle')}
            note={t('trading.hourEntryWinNote', { value: number.format(average ?? 0) })}
            help={t('trading.hourEntryWinHelp')}
          />
          <Hour_Entry_Chart build={winChart} />
        </section>
        <section className="Factsheet_Panel Overview_Section">
          <Panel_Head
            title={t('trading.hourEntryBarsTitle')}
            note={t('trading.hourEntryBarsNote', { timeframe })}
            help={t('trading.hourEntryBarsHelp')}
          />
          <Hour_Entry_Chart build={barsChart} />
        </section>
      </div>

      <section className="Factsheet_Panel Overview_Section">
        <Panel_Head
          title={t('trading.hourEntryTableTitle')}
          note={t('trading.hourEntryTableNote')}
          help={t('trading.hourEntryTableHelp')}
        />
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourEntryCol_hour')}</th>
                <th>{t('trading.hourEntryCol_session')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pct')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_win')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_stops')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_expectancy')}</th>
                <th>{t('trading.hourEntryCol_top')}</th>
              </tr>
            </thead>
            <tbody>
              {hours.map((row) => (
                <tr key={row.hour} className={row.n && row.n < minTrades ? 'Hour_Entry_Few' : undefined}>
                  <td>{hourLabel(row.hour)}</td>
                  <td>{t(`trading.hourEntrySession_${row.session}`)}</td>
                  <td className="Numeric">{number.format(row.n)}</td>
                  <td className="Numeric">{row.pct != null ? `${percent.format(row.pct)}%` : '—'}</td>
                  <td className="Numeric">{row.win != null ? `${number.format(row.win)}%` : '—'}</td>
                  <td className="Numeric">{row.stops != null ? number.format(row.stops) : '—'}</td>
                  <td className={`Numeric Strong ${tone(row.pnl)}`}>
                    {row.pnl != null ? signed(row.pnl, number) : '—'}
                  </td>
                  <td className={`Numeric ${tone(row.expectancy)}`}>
                    {row.expectancy != null ? signed(row.expectancy, decimal) : '—'}
                  </td>
                  <td>
                    {row.topEntry != null ? (
                      <span className="Hour_Entry_Top">
                        <span className={`Hour_Entry_Dot Series_${seriesOf(entryIndex(row.topEntry))}`} aria-hidden />
                        {entryName(row.topEntry)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
};

export default Hour_Entry;
