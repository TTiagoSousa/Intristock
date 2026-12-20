import { useTranslation } from 'react-i18next';
import type { Run_Session_Moments } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import type { Hour_Build } from './Hour_Panel';
import { useSessionFormat } from './sessionFormat';

interface Props {
  sessionMoments: Run_Session_Moments;
  unit: string;
  language: string;
}

type Chart = Run_Session_Moments['charts'][number];

/**
 * Sessões e gaps → Momentos-chave, da coluna `sessionMoments`: o P&L médio por trade conforme a
 * hora de entrada face à abertura de Nova Iorque (linha toda), à vela das 00h UTC e à abertura
 * de Londres (lado a lado), e a tabela das vezes com posição em cada momento (linha toda).
 */
const Session_Moments = ({ sessionMoments, unit, language }: Props) => {
  const { t } = useTranslation();
  const format = useSessionFormat(unit, language);
  const count = (value: number) => format.number.format(value);

  if (!sessionMoments.total) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const offsetLabel = (chart: Chart, offset: number) =>
    offset === 0
      ? chart.moment === 'daily'
        ? '00h'
        : t('trading.sessionMomentOpen')
      : `${offset > 0 ? '+' : '−'}${Math.abs(offset)}h`;

  const build =
    (chart: Chart): Hour_Build =>
    (token) => ({
      categories: chart.bars.map((bar) => offsetLabel(chart, bar.offset)),
      series: [
        {
          name: t('trading.sessionMomentPnl'),
          data: chart.bars.map((bar) => ({
            value: bar.pnl,
            color: (bar.pnl ?? 0) >= 0 ? token('gain') : token('loss'),
          })),
        },
      ],
      valueFormatter: (value: number) => format.money(value),
      valueAxis: { format: (value: number) => format.number.format(value) },
    });

  const chartOf = (moment: Chart['moment']) => sessionMoments.charts.find((chart) => chart.moment === moment);
  const panel = (moment: Chart['moment'], wide = false) => {
    const chart = chartOf(moment);
    if (!chart) return null;
    return (
      <Hour_Panel
        wide={wide}
        title={t(`trading.sessionMomentTitle_${moment}`)}
        note={t(`trading.sessionMomentNote_${moment}`)}
        help={t('trading.sessionMomentHelp')}
      >
        <Hour_Chart build={build(chart)} />
      </Hour_Panel>
    );
  };

  return (
    <div className="Hour_Tab_Grid">
      {panel('ny_open', true)}
      {panel('daily')}
      {panel('london_open')}
      <Hour_Panel
        wide
        title={t('trading.sessionMomentsTitle')}
        note={t('trading.sessionMomentsNote')}
        help={t('trading.sessionMomentsHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.sessionCol_moment')}</th>
                <th>{t('trading.sessionCol_lisbon')}</th>
                <th className="Numeric">{t('trading.sessionCol_held')}</th>
                <th className="Numeric">{t('trading.sessionCol_heldPct')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
              </tr>
            </thead>
            <tbody>
              {sessionMoments.moments.map((row) => (
                <tr key={row.moment}>
                  <td>{t(`trading.sessionMoment_${row.moment}`)}</td>
                  <td>{row.lisbon.map((time) => time.replace(':', 'h')).join(' / ') || '—'}</td>
                  <td className="Numeric">
                    {count(row.held)} / {count(row.count)}
                  </td>
                  <td className="Numeric">{format.pct(row.pct)}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className={`Numeric ${format.tone(row.pnl)}`}>{format.money(row.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
    </div>
  );
};

export default Session_Moments;
