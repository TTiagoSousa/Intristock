import { useTranslation } from 'react-i18next';
import type { Run_Hour_Exit } from '../../../../Hooks/Trading/simulationRun';
import { Entry_Tag, Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import { EVERY_OTHER_HOUR, useHourFormat } from './hourTabFormat';
import type { Hour_Build } from './Hour_Panel';
import { hourLabel } from './factsheetFormat';

interface Props {
  hourExit: Run_Hour_Exit;
  unit: string;
  language: string;
}

/**
 * Horários → Hora de saída, da coluna `hourExit`: as saídas de cada hora (Lisboa) por motivo, na
 * largura toda; lado a lado os stops (a madrugada a cinzento) e as saídas a ganhar; e a tabela de
 * cada entrada (onde cai o stop). O simulador já fez as contas.
 */
const Hour_Exit = ({ hourExit, unit, language }: Props) => {
  const { t } = useTranslation();
  const { hours, entries, earlyLastHour, reasons } = hourExit;
  const format = useHourFormat(unit, language, entries);
  const categories = hours.map((row) => hourLabel(row.hour));
  const count = (value: number) => format.number.format(value);

  if (!hourExit.total) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const reasonsChart: Hour_Build = (token) => ({
    categories,
    stacked: true,
    categoryAxis: EVERY_OTHER_HOUR,
    legend: { show: true, position: 'top', align: 'start', marker: 'circle', interactive: true },
    series: reasons.map((reason) => ({
      id: reason,
      name: t(`trading.hourExitReason_${reason}`),
      stack: 'exits',
      color: token(`reason-${reason}`),
      data: hours.map((row) => row.byReason[reason] || null),
    })),
    valueFormatter: count,
    valueAxis: { format: count },
  });

  const stopsChart: Hour_Build = (token) => ({
    categories,
    categoryAxis: EVERY_OTHER_HOUR,
    series: [
      {
        name: t('trading.hourExitStops'),
        data: hours.map((row) =>
          row.stops ? { value: row.stops, color: token(row.hour <= earlyLastHour ? 'early' : 'stop') } : null,
        ),
      },
    ],
    valueFormatter: count,
    valueAxis: { min: 0, format: count },
  });

  const winsChart: Hour_Build = (token) => ({
    categories,
    categoryAxis: EVERY_OTHER_HOUR,
    series: [{ name: t('trading.hourExitWins'), color: token('win'), data: hours.map((row) => row.wins || null) }],
    valueFormatter: count,
    valueAxis: { min: 0, format: count },
  });

  return (
    <div className="Hour_Tab_Grid">
      <Hour_Panel
        wide
        title={t('trading.hourExitReasonsTitle')}
        note={t('trading.hourExitReasonsNote')}
        help={t('trading.hourExitReasonsHelp')}
      >
        <Hour_Chart build={reasonsChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourExitStopsTitle')}
        note={t('trading.hourExitStopsNote', { to: hourLabel(earlyLastHour) })}
        help={t('trading.hourExitStopsHelp')}
      >
        <Hour_Chart build={stopsChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourExitWinsTitle')}
        note={t('trading.hourExitWinsNote')}
        help={t('trading.hourExitWinsHelp')}
      >
        <Hour_Chart build={winsChart} />
      </Hour_Panel>
      <Hour_Panel
        wide
        title={t('trading.hourExitTableTitle')}
        note={t('trading.hourExitTableNote')}
        help={t('trading.hourExitTableHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourExitCol_entry')}</th>
                <th className="Numeric">{t('trading.hourExitCol_stops')}</th>
                <th>{t('trading.hourExitCol_topStops')}</th>
                <th className="Numeric">{t('trading.hourExitCol_avgEntry')}</th>
                <th className="Numeric">{t('trading.hourExitCol_avgExit')}</th>
                <th className="Numeric">{t('trading.hourExitCol_topWin')}</th>
                <th className="Numeric">{t('trading.hourExitCol_firstHour')}</th>
                <th className="Numeric">{t('trading.hourExitCol_early')}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => (
                <tr key={entry.rule}>
                  <td>
                    <Entry_Tag index={index} name={format.entryName(entry.rule)} />
                  </td>
                  <td className="Numeric">{count(entry.stops)}</td>
                  <td>
                    {entry.topStopHours.length
                      ? entry.topStopHours.map((top) => `${hourLabel(top.hour)} (${count(top.n)})`).join(', ')
                      : '—'}
                  </td>
                  <td className="Numeric">{format.clock(entry.avgEntry)}</td>
                  <td className="Numeric">{format.clock(entry.avgExit)}</td>
                  <td className="Numeric">{entry.topWinHour != null ? hourLabel(entry.topWinHour) : '—'}</td>
                  <td className="Numeric">
                    {entry.stops
                      ? `${count(entry.firstHourStops)} (${format.pct(entry.firstHourPct)})`
                      : count(entry.firstHourStops)}
                  </td>
                  <td className={`Numeric ${entry.earlyStops ? 'Negative' : ''}`}>{count(entry.earlyStops)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
    </div>
  );
};

export default Hour_Exit;
