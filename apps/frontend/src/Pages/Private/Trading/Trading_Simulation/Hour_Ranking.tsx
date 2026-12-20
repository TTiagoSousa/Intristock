import { useTranslation } from 'react-i18next';
import type { Hour_Ranking_Row, Run_Hour_Ranking } from '../../../../Hooks/Trading/simulationRun';
import Factsheet_Help from './Factsheet_Help';
import type { Hour_Mode } from './Hour_Map';
import { hourLabel } from './factsheetFormat';

interface Props {
  ranking: Run_Hour_Ranking;
  // A hora usada no mapa: as tabelas agrupam pela mesma
  mode: Hour_Mode;
  unit: string;
  language: string;
  // Abre o separador Filtros sugeridos
  onFilters: () => void;
}

// Uma segunda-feira qualquer (UTC), para os nomes dos dias na língua do ecrã
const MONDAY_MS = Date.UTC(2024, 0, 1);

/**
 * Horários → as 6 melhores e as 6 piores combinações dia da semana + hora pelo P&L médio
 * (só as com `minTrades` ou mais), da coluna `hourRanking`, lado a lado por baixo do mapa e
 * pela mesma hora (entrada ou saída). O simulador já as escolheu e ordenou: aqui só a tabela.
 */
const Hour_Ranking = ({ ranking, mode, unit, language, onFilters }: Props) => {
  const { t } = useTranslation();
  const side = ranking[mode];
  const weekday = new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' });
  // "Sex 21h": o dia curto sem o ponto, com maiúscula
  const dayName = (day: number) => {
    const name = weekday.format(new Date(MONDAY_MS + day * 86_400_000)).replace('.', '');
    return name.charAt(0).toLocaleUpperCase(language) + name.slice(1);
  };
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
  const money = (value: number) => {
    const text = `${number.format(Math.abs(value))} ${unit}`;
    if (Math.round(value) === 0) return text;
    return `${value > 0 ? '+' : '−'}${text}`;
  };
  const tone = (value: number) => (Math.round(value) > 0 ? 'Positive' : Math.round(value) < 0 ? 'Negative' : '');

  const table = (rows: Hour_Ranking_Row[]) =>
    rows.length ? (
      <div className="Factsheet_Table_Scroll">
        <table className="Factsheet_Table Hour_Ranking_Table">
          <thead>
            <tr>
              <th>{t('trading.hourRankingCol_slot')}</th>
              <th className="Numeric">{t('trading.hourRankingCol_trades')}</th>
              <th className="Numeric">{t('trading.hourRankingCol_avg')}</th>
              <th className="Numeric">{t('trading.hourRankingCol_total')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.day}:${row.hour}`}>
                <td>
                  {dayName(row.day)} {hourLabel(row.hour)}
                </td>
                <td className="Numeric">{number.format(row.n)}</td>
                <td className={`Numeric Strong ${tone(row.avg)}`}>{money(row.avg)}</td>
                <td className={`Numeric ${tone(row.total)}`}>{money(row.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <p className="Simulator_Hint Hour_Ranking_Empty">{t('trading.hourRankingEmpty', { count: ranking.minTrades })}</p>
    );

  const help = t('trading.hourRankingHelp', { count: ranking.minTrades });

  return (
    <div className="Hour_Ranking">
      <section className="Factsheet_Panel Overview_Section">
        <div className="Factsheet_Panel_Header">
          <div className="Overview_Section_Heading">
            <h3 className="Factsheet_Panel_Title Overview_Section_Title">
              {t('trading.hourRankingBestTitle', { count: 6 })}
              <Factsheet_Help text={help} />
            </h3>
            <p className="Factsheet_Panel_Note Overview_Section_Note">
              {t(`trading.hourRankingBestNote_${mode}`, { count: ranking.minTrades })}
            </p>
          </div>
        </div>
        {table(side.best)}
      </section>
      <section className="Factsheet_Panel Overview_Section">
        <div className="Factsheet_Panel_Header">
          <div className="Overview_Section_Heading">
            <h3 className="Factsheet_Panel_Title Overview_Section_Title">
              {t('trading.hourRankingWorstTitle', { count: 6 })}
              <Factsheet_Help text={help} />
            </h3>
            <p className="Factsheet_Panel_Note Overview_Section_Note">{t('trading.hourRankingWorstNote')}</p>
          </div>
          <button type="button" className="Hour_Ranking_Link" onClick={onFilters}>
            {t('trading.hoursTab_filters')}
          </button>
        </div>
        {table(side.worst)}
      </section>
    </div>
  );
};

export default Hour_Ranking;
