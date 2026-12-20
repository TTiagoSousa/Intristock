import { useTranslation } from 'react-i18next';
import type { Run_Hour_Seasonality } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import { useHourFormat } from './hourTabFormat';
import type { Hour_Build } from './Hour_Panel';

interface Props {
  hourSeasonality: Run_Hour_Seasonality;
  unit: string;
  language: string;
  // O ativo da simulação (a base do mercado, BTC…)
  asset: string;
}

const monthNames = (language: string) =>
  Array.from({ length: 12 }, (_, month) =>
    new Intl.DateTimeFormat(language, { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, month, 15))),
  );

/**
 * Horários → Sazonalidade, da coluna `hourSeasonality`: o retorno médio de cada mês do calendário
 * contra o ativo, na largura toda; por baixo, lado a lado, os trimestres e a tabela do início, meio
 * e fim do mês. O simulador já fez as contas.
 */
const Hour_Seasonality = ({ hourSeasonality, unit, language, asset }: Props) => {
  const { t } = useTranslation();
  const { months, quarters, monthParts, fromYear, toYear } = hourSeasonality;
  const format = useHourFormat(unit, language);
  const names = monthNames(language);
  const years = Math.max(0, ...months.map((row) => row.years));

  if (!months.some((row) => row.years)) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const monthsChart: Hour_Build = (token) => ({
    categories: names,
    legend: { show: true, position: 'top', align: 'start', marker: 'circle', interactive: true },
    series: [
      {
        id: 'strategy',
        name: t('trading.hourSeasonStrategy'),
        color: token('series-1'),
        data: months.map((row) => row.strategy),
      },
      { id: 'asset', name: asset, color: token('asset'), data: months.map((row) => row.asset) },
    ],
    valueFormatter: (value) => format.signedPct(value),
    valueAxis: { format: (value) => `${format.number.format(value)}%` },
  });

  const quartersChart: Hour_Build = (token) => ({
    categories: quarters.map((row) => t('trading.hourSeasonQuarter', { n: row.index })),
    orientation: 'horizontal',
    categoryGap: 0.4,
    labels: { show: true, position: 'outside', format: (value) => format.signedPct(value) },
    series: [
      {
        name: t('trading.hourSeasonQuarterValue'),
        data: quarters.map((row) =>
          row.strategy != null ? { value: row.strategy, color: token(row.strategy >= 0 ? 'gain' : 'loss') } : null,
        ),
      },
    ],
    valueFormatter: (value) => format.signedPct(value),
    valueAxis: { format: (value) => `${format.number.format(value)}%` },
  });

  return (
    <div className="Hour_Tab_Grid">
      <Hour_Panel
        wide
        title={t('trading.hourSeasonMonthsTitle')}
        note={t('trading.hourSeasonMonthsNote', { from: fromYear, to: toYear, count: years })}
        help={t('trading.hourSeasonMonthsHelp')}
      >
        <Hour_Chart build={monthsChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourSeasonQuartersTitle')}
        note={t('trading.hourSeasonQuartersNote')}
        help={t('trading.hourSeasonQuartersHelp')}
      >
        <Hour_Chart build={quartersChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.hourSeasonPartsTitle')}
        note={t('trading.hourSeasonPartsNote')}
        help={t('trading.hourSeasonPartsHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourSeasonCol_part')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_win')}</th>
                <th className="Numeric">{t('trading.hourSeasonCol_r')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
              </tr>
            </thead>
            <tbody>
              {monthParts.map((row) => (
                <tr key={row.part}>
                  <td>{t(`trading.hourSeasonPart_${row.part}`)}</td>
                  <td className="Numeric">{format.number.format(row.n)}</td>
                  <td className="Numeric">{format.pct(row.win)}</td>
                  <td className={`Numeric ${format.tone(row.r)}`}>{format.rValue(row.r)}</td>
                  <td className={`Numeric Strong ${format.tone(row.pnl)}`}>{format.money(row.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
    </div>
  );
};

export default Hour_Seasonality;
