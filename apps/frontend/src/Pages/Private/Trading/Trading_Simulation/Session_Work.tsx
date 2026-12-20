import { useTranslation } from 'react-i18next';
import type { Run_Session_Work } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import type { Hour_Build } from './Hour_Panel';
import { hourLabel } from './factsheetFormat';
import { EVERY_OTHER_HOUR } from './hourTabFormat';
import { useSessionFormat } from './sessionFormat';

interface Props {
  sessionWork: Run_Session_Work;
  unit: string;
  language: string;
}

/**
 * Sessões e gaps → Horário de trabalho, da coluna `sessionWork`: lado a lado, os trades no
 * horário de trabalho de Lisboa e fora dele, e a hora de inverno contra a de verão; por baixo,
 * na linha toda, os trades por hora nos dias úteis e ao fim de semana (média por dia).
 */
const Session_Work = ({ sessionWork, unit, language }: Props) => {
  const { t } = useTranslation();
  const format = useSessionFormat(unit, language);
  const count = (value: number) => format.number.format(value);
  const average = new Intl.NumberFormat(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (!sessionWork.total) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const work = sessionWork.periods.find((row) => row.period === 'work');
  const night = sessionWork.periods.find((row) => row.period === 'night');
  const verdict = sessionWork.better
    ? `trading.sessionSeasonBetter_${sessionWork.better}`
    : 'trading.sessionSeasonSame';

  const hoursChart: Hour_Build = (token) => ({
    categories: sessionWork.hours.map((row) => hourLabel(row.hour)),
    series: [
      {
        name: t('trading.sessionWorkWeekdays'),
        color: token('weekday'),
        data: sessionWork.hours.map((row) => row.weekday),
      },
      {
        name: t('trading.sessionWorkWeekend'),
        color: token('weekend'),
        data: sessionWork.hours.map((row) => row.weekend),
      },
    ],
    legend: { show: true, position: 'top', align: 'start', marker: 'square' },
    categoryAxis: EVERY_OTHER_HOUR,
    valueFormatter: (value: number) => average.format(value),
    valueAxis: { min: 0, format: (value: number) => average.format(value) },
  });

  return (
    <div className="Hour_Tab_Grid">
      <Hour_Panel
        title={t('trading.sessionWorkTitle')}
        note={t('trading.sessionWorkNote', {
          from: hourLabel(sessionWork.workFrom),
          to: hourLabel(sessionWork.workTo),
        })}
        help={t('trading.sessionWorkHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.sessionCol_period')}</th>
                <th className="Numeric">{t('trading.sessionCol_weekPct')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.sessionCol_per100h')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_win')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
              </tr>
            </thead>
            <tbody>
              {sessionWork.periods.map((row) => (
                <tr key={row.period}>
                  <td>{t(`trading.sessionWorkPeriod_${row.period}`)}</td>
                  <td className="Numeric">{format.pct(row.weekPct)}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className="Numeric">{row.per100h == null ? '—' : format.decimal.format(row.per100h)}</td>
                  <td className="Numeric">{format.pct(row.win)}</td>
                  <td className={`Numeric ${format.tone(row.pnl)}`}>{format.money(row.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {work && night && (
          <p className="Factsheet_Panel_Note Session_Footnote">
            {t('trading.sessionWorkSummary', { work: format.money(work.pnl), night: format.money(night.pnl) })}
          </p>
        )}
      </Hour_Panel>

      <Hour_Panel
        title={t('trading.sessionSeasonTitle')}
        note={t('trading.sessionSeasonNote')}
        help={t('trading.sessionSeasonHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.sessionCol_period')}</th>
                <th>{t('trading.sessionCol_utcOffset')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_win')}</th>
                <th className="Numeric">{t('trading.hourSeasonCol_r')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
              </tr>
            </thead>
            <tbody>
              {sessionWork.seasons.map((row) => (
                <tr key={row.season}>
                  <td>{t(`trading.sessionSeason_${row.season}`)}</td>
                  <td>UTC+{row.offset}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className="Numeric">{format.pct(row.win)}</td>
                  <td className={`Numeric ${format.tone(row.r)}`}>{format.rValue(row.r)}</td>
                  <td className={`Numeric ${format.tone(row.pnl)}`}>{format.money(row.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="Factsheet_Panel_Note Session_Footnote">{t(verdict)}</p>
      </Hour_Panel>

      <Hour_Panel
        wide
        title={t('trading.sessionWorkHoursTitle')}
        note={t('trading.sessionWorkHoursNote', {
          weekdays: count(sessionWork.weekdays),
          weekend: count(sessionWork.weekendDays),
        })}
        help={t('trading.sessionWorkHoursHelp')}
      >
        <Hour_Chart build={hoursChart} />
      </Hour_Panel>
    </div>
  );
};

export default Session_Work;
