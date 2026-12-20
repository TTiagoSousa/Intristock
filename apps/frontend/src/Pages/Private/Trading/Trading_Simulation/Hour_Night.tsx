import { useTranslation } from 'react-i18next';
import type { Run_Hour_Night } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import { useHourFormat } from './hourTabFormat';
import type { Hour_Build } from './Hour_Panel';
import { hourLabel } from './factsheetFormat';

interface Props {
  hourNight: Run_Hour_Night;
  unit: string;
  language: string;
  timeframe: string;
}

/**
 * Horários → Noite, da coluna `hourNight`: os 4 cartões dos trades que passam a noite contra os
 * outros, na largura toda; por baixo, lado a lado, a tabela por faixa de abertura e os stops de
 * madrugada de cada hora. O simulador já fez as contas.
 */
const Hour_Night = ({ hourNight, unit, language, timeframe }: Props) => {
  const { t } = useTranslation();
  const { night, others, bands, earlyStopsByHour, nightEndHour, earlyLastHour } = hourNight;
  const format = useHourFormat(unit, language);
  const count = (value: number) => format.number.format(value);
  const bars = (value: number | null) => (value == null ? '—' : format.number.format(value));
  const band = (from: number, to: number) => `${hourLabel(from)}–${hourLabel(to)}`;

  if (!hourNight.total) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const cards = [
    {
      key: 'count',
      value: count(night.n),
      tone: '',
      note: t('trading.hourNightCardCountNote', { value: format.pct(night.pct) }),
    },
    {
      key: 'expectancy',
      value: format.rValue(night.r),
      tone: format.tone(night.r),
      note: t('trading.hourNightCardExpectancyNote', { value: format.rValue(others.r) }),
    },
    {
      key: 'early',
      value: count(night.earlyStops),
      tone: night.earlyStops ? 'Negative' : '',
      note: t('trading.hourNightCardEarlyNote', {
        value: format.pct(night.n ? (night.earlyStops / night.n) * 100 : null),
      }),
    },
    {
      key: 'bars',
      value: t('trading.hourNightBarsValue', { value: bars(night.bars) }),
      tone: '',
      note: t('trading.hourNightCardBarsNote', { value: bars(others.bars), timeframe }),
    },
  ];

  const earlyChart: Hour_Build = (token) => ({
    categories: earlyStopsByHour.map((row) => hourLabel(row.hour)),
    series: [
      {
        name: t('trading.hourNightEarlyStops'),
        color: token('stop'),
        data: earlyStopsByHour.map((row) => row.n || null),
      },
    ],
    valueFormatter: count,
    valueAxis: { min: 0, format: count },
  });

  return (
    <div className="Hour_Tab_Grid">
      <Hour_Panel
        wide
        title={t('trading.hourNightCardsTitle')}
        note={t('trading.hourNightCardsNote', { to: hourLabel(nightEndHour) })}
        help={t('trading.hourNightCardsHelp')}
      >
        <div className="Hour_Night_Cards">
          {cards.map((card) => (
            <div key={card.key} className="Hour_Night_Card">
              <span className="Hour_Night_Card_Label">{t(`trading.hourNightCard_${card.key}`)}</span>
              <strong className={`Hour_Night_Card_Value ${card.tone}`}>{card.value}</strong>
              <span className="Hour_Night_Card_Note">{card.note}</span>
            </div>
          ))}
        </div>
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourNightBandsTitle')}
        note={t('trading.hourNightBandsNote')}
        help={t('trading.hourNightBandsHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourNightCol_opened')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourNightCol_nightPct')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_win')}</th>
                <th className="Numeric">{t('trading.hourSeasonCol_r')}</th>
                <th className="Numeric">{t('trading.hourNightCol_early')}</th>
              </tr>
            </thead>
            <tbody>
              {bands.map((row) => (
                <tr key={row.from}>
                  <td>{band(row.from, row.to)}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className="Numeric">{format.pct(row.nightPct)}</td>
                  <td className="Numeric">{format.pct(row.win)}</td>
                  <td className={`Numeric ${format.tone(row.r)}`}>{format.rValue(row.r)}</td>
                  <td className={`Numeric ${row.earlyStops ? 'Negative' : ''}`}>{count(row.earlyStops)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourNightEarlyTitle')}
        note={t('trading.hourNightEarlyNote', { to: hourLabel(earlyLastHour) })}
        help={t('trading.hourNightEarlyHelp')}
      >
        <Hour_Chart build={earlyChart} />
      </Hour_Panel>
    </div>
  );
};

export default Hour_Night;
