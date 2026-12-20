import { useTranslation } from 'react-i18next';
import type { Run_Session_Weekend } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import type { Hour_Build } from './Hour_Panel';
import { weekdayNames } from './hourTabFormat';
import { useSessionFormat } from './sessionFormat';

interface Props {
  sessionWeekend: Run_Session_Weekend;
  unit: string;
  language: string;
}

// Uma etiqueta de data a cada tantas barras no gráfico dos últimos dias
const DATE_EVERY = 30;

/**
 * Sessões e gaps → Fins de semana e gaps, da coluna `sessionWeekend` (tudo em UTC): os cartões
 * na linha toda; lado a lado, a variação da vela das 00h UTC dos últimos dias e a média por dia
 * da semana; e lado a lado, as janelas do fim de semana e os trades por tipo de passagem.
 */
const Session_Weekend = ({ sessionWeekend, unit, language }: Props) => {
  const { t } = useTranslation();
  const format = useSessionFormat(unit, language);
  const count = (value: number) => format.number.format(value);
  const days = weekdayNames(language, 'short');
  const date = new Intl.DateTimeFormat(language, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const shortDate = new Intl.DateTimeFormat(language, { day: '2-digit', month: '2-digit', timeZone: 'UTC' });

  if (!sessionWeekend.total) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const { biggest } = sessionWeekend;
  const cards = [
    {
      key: 'candles',
      value: count(sessionWeekend.candles),
      tone: '',
      note: t('trading.sessionWeekendCandlesNote', { value: count(sessionWeekend.mondays) }),
    },
    {
      key: 'mean',
      value: format.pctN(sessionWeekend.meanMove, 2),
      tone: '',
      note: t('trading.sessionWeekendMeanNote'),
    },
    {
      key: 'biggest',
      value: biggest ? format.signed(biggest.pct) : '—',
      tone: biggest ? format.tone(biggest.pct) : '',
      note: biggest ? date.format(new Date(biggest.day)) : '',
    },
    {
      key: 'crossing',
      value: count(sessionWeekend.crossDaily),
      tone: '',
      note: t('trading.sessionWeekendCrossingNote', {
        pct: format.pct(sessionWeekend.crossDailyPct),
        weekend: count(sessionWeekend.crossWeekend),
      }),
    },
    {
      key: 'gaps',
      value: count(sessionWeekend.gapStops),
      tone: sessionWeekend.gapStops ? 'Negative' : '',
      note: t('trading.sessionWeekendGapsNote'),
    },
    {
      key: 'cost',
      value: format.money(sessionWeekend.gapCost),
      tone: format.tone(sessionWeekend.gapCost),
      note: t('trading.sessionWeekendCostNote'),
    },
  ];

  const recentChart: Hour_Build = (token) => ({
    categories: sessionWeekend.recent.map((row) => shortDate.format(new Date(row.day))),
    series: [
      {
        name: t('trading.sessionWeekendMove'),
        data: sessionWeekend.recent.map((row) => ({
          value: row.pct,
          color: row.pct >= 0 ? token('gain') : token('loss'),
        })),
      },
    ],
    categoryGap: 0.15,
    radius: 1,
    categoryAxis: { format: (label: string, index: number) => (index % DATE_EVERY === 0 ? label : '') },
    valueFormatter: (value: number) => format.signed(value, 2),
    valueAxis: { format: (value: number) => format.pctN(value, 1) },
  });

  const weekdayChart: Hour_Build = (token) => {
    const top = Math.max(...sessionWeekend.byWeekday.map((row) => row.pct ?? 0));
    return {
      categories: sessionWeekend.byWeekday.map((row) => days[row.day]),
      series: [
        {
          name: t('trading.sessionWeekendDayMove'),
          data: sessionWeekend.byWeekday.map((row) => ({
            value: row.pct,
            color: row.pct != null && row.pct === top ? token('highlight') : token('weekend'),
          })),
        },
      ],
      valueFormatter: (value: number) => format.pctN(value, 2),
      valueAxis: { min: 0, format: (value: number) => format.pctN(value, 2) },
    };
  };

  return (
    <div className="Hour_Tab_Grid">
      <Hour_Panel
        wide
        title={t('trading.sessionWeekendTitle')}
        note={t('trading.sessionWeekendNote')}
        help={t('trading.sessionWeekendHelp')}
      >
        <div className="Hour_Night_Cards Session_Cards_Six">
          {cards.map((card) => (
            <div key={card.key} className="Hour_Night_Card">
              <span className="Hour_Night_Card_Label">{t(`trading.sessionWeekendCard_${card.key}`)}</span>
              <strong className={`Hour_Night_Card_Value ${card.tone}`}>{card.value}</strong>
              <span className="Hour_Night_Card_Note">{card.note}</span>
            </div>
          ))}
        </div>
      </Hour_Panel>

      <Hour_Panel
        title={t('trading.sessionWeekendRecentTitle')}
        note={t('trading.sessionWeekendRecentNote', { count: sessionWeekend.recent.length })}
        help={t('trading.sessionWeekendRecentHelp')}
      >
        <Hour_Chart build={recentChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.sessionWeekendDaysTitle')}
        note={t('trading.sessionWeekendDaysNote')}
        help={t('trading.sessionWeekendDaysHelp')}
      >
        <Hour_Chart build={weekdayChart} />
      </Hour_Panel>

      <Hour_Panel
        title={t('trading.sessionWeekendWindowsTitle')}
        note={t('trading.sessionWeekendWindowsNote')}
        help={t('trading.sessionWeekendWindowsHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.sessionCol_period')}</th>
                <th className="Numeric">{t('trading.sessionCol_volumeVsWeek')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourSeasonCol_r')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
              </tr>
            </thead>
            <tbody>
              {sessionWeekend.windows.map((row) => (
                <tr key={row.window}>
                  <td>{t(`trading.sessionWeekendWindow_${row.window}`)}</td>
                  <td className="Numeric">{format.signed(row.volumeVsWeek, 0)}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className={`Numeric ${format.tone(row.r)}`}>{format.rValue(row.r)}</td>
                  <td className={`Numeric ${format.tone(row.pnl)}`}>{format.money(row.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.sessionWeekendGroupsTitle')}
        note={t('trading.sessionWeekendGroupsNote')}
        help={t('trading.sessionWeekendGroupsHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.sessionCol_group')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_stops')}</th>
                <th className="Numeric">{t('trading.sessionCol_gaps')}</th>
              </tr>
            </thead>
            <tbody>
              {sessionWeekend.groups.map((row) => (
                <tr key={row.group} className={row.group === 'all' ? 'Session_Current' : undefined}>
                  <td>{t(`trading.sessionWeekendGroup_${row.group}`)}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className={`Numeric ${format.tone(row.pnl)}`}>{format.money(row.pnl)}</td>
                  <td className="Numeric">
                    {count(row.stops)} ({format.pct(row.n ? (row.stops / row.n) * 100 : null)})
                  </td>
                  <td className="Numeric">{count(row.gaps)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
    </div>
  );
};

export default Session_Weekend;
