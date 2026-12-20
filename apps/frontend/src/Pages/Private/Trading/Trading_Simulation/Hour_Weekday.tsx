import { useTranslation } from 'react-i18next';
import type { Run_Hour_Weekday } from '../../../../Hooks/Trading/simulationRun';
import { Entry_Tag, Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import { seriesOf, useHourFormat, weekdayNames } from './hourTabFormat';
import type { Hour_Build } from './Hour_Panel';

interface Props {
  hourWeekday: Run_Hour_Weekday;
  unit: string;
  language: string;
  timeframe: string;
}

/**
 * Horários → Por dia da semana, da coluna `hourWeekday`, em 2 × 2: a tabela de cada dia, os stops
 * abertos vs atingidos, o P&L por dia e entrada e a duração até cada tipo de saída. O simulador
 * já fez as contas.
 */
const Hour_Weekday = ({ hourWeekday, unit, language, timeframe }: Props) => {
  const { t } = useTranslation();
  const { days, entries, durationReasons } = hourWeekday;
  const format = useHourFormat(unit, language, entries);
  const long = weekdayNames(language, 'long');
  const short = weekdayNames(language, 'short');
  const count = (value: number) => format.number.format(value);
  const bars = (value: number | null) => (value == null ? '—' : format.decimal.format(value));

  if (!hourWeekday.total) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const stopsChart: Hour_Build = (token) => ({
    categories: short,
    legend: { show: true, position: 'top', align: 'start', marker: 'circle' },
    series: [
      { name: t('trading.hourWeekdayStopsOpened'), color: token('stop'), data: days.map((row) => row.stopsOpened) },
      { name: t('trading.hourWeekdayStopsHit'), color: token('stop-light'), data: days.map((row) => row.stopsHit) },
    ],
    valueFormatter: count,
    valueAxis: { min: 0, format: count },
  });

  const pnlChart: Hour_Build = (token) => ({
    categories: short,
    legend: { show: true, position: 'top', align: 'start', marker: 'circle', interactive: true },
    series: entries.map((entry, index) => ({
      id: String(entry.rule),
      name: format.entryName(entry.rule),
      color: token(`series-${seriesOf(index)}`),
      data: days.map((row) => row.byEntry[String(entry.rule)] ?? null),
    })),
    valueFormatter: (value) => format.money(value),
    valueAxis: { format: (value) => format.number.format(value) },
  });

  return (
    <div className="Hour_Tab_Grid">
      <Hour_Panel
        title={t('trading.hourWeekdayTableTitle')}
        note={t('trading.hourWeekdayTableNote')}
        help={t('trading.hourWeekdayTableHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourWeekdayCol_day')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_win')}</th>
                <th className="Numeric">{t('trading.hourWeekdayCol_stops')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
                <th className="Numeric">{t('trading.hourWeekdayCol_r')}</th>
                <th>{t('trading.hourWeekdayCol_best')}</th>
              </tr>
            </thead>
            <tbody>
              {days.map((row) => (
                <tr key={row.day}>
                  <td>{long[row.day]}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className="Numeric">{format.pct(row.win)}</td>
                  <td className="Numeric">{format.pct(row.stopsPct)}</td>
                  <td className={`Numeric Strong ${format.tone(row.pnl)}`}>{format.money(row.pnl)}</td>
                  <td className={`Numeric ${format.tone(row.r)}`}>{format.rValue(row.r)}</td>
                  <td>
                    {row.bestEntry != null ? (
                      <Entry_Tag index={format.entryIndex(row.bestEntry)} name={format.entryName(row.bestEntry)} />
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourWeekdayStopsTitle')}
        note={t('trading.hourWeekdayStopsNote')}
        help={t('trading.hourWeekdayStopsHelp')}
      >
        <Hour_Chart build={stopsChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourWeekdayPnlTitle')}
        note={t('trading.hourWeekdayPnlNote', { unit })}
        help={t('trading.hourWeekdayPnlHelp')}
      >
        <Hour_Chart build={pnlChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourWeekdayBarsTitle')}
        note={t('trading.hourWeekdayBarsNote', { timeframe })}
        help={t('trading.hourWeekdayBarsHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourWeekdayCol_day')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourWeekdayCol_bars')}</th>
                {durationReasons.map((reason) => (
                  <th key={reason} className="Numeric">
                    {t(`trading.hourWeekdayCol_to_${reason}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((row) => (
                <tr key={row.day}>
                  <td>{long[row.day]}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className="Numeric Strong">{bars(row.bars)}</td>
                  {durationReasons.map((reason) => (
                    <td key={reason} className="Numeric">
                      {bars(row.barsTo[reason])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
    </div>
  );
};

export default Hour_Weekday;
