import { useTranslation } from 'react-i18next';
import type { Run_Session_World } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Notice, Hour_Panel } from './Hour_Panel';
import { hourLabel } from './factsheetFormat';
import { useSessionFormat } from './sessionFormat';

interface Props {
  sessionWorld: Run_Session_World;
  unit: string;
  language: string;
}

/**
 * Sessões e gaps → Sessões mundiais, da coluna `sessionWorld`: os trades pela sessão aberta na
 * hora de entrada, a primeira e a última hora de cada sessão e as regras de sessão corridas no
 * motor. As três tabelas ocupam a linha toda. O simulador já fez as contas.
 */
const Session_World = ({ sessionWorld, unit, language }: Props) => {
  const { t } = useTranslation();
  const format = useSessionFormat(unit, language);
  const count = (value: number) => format.number.format(value);

  if (!sessionWorld.total) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const rules = sessionWorld.rules;
  const current = rules?.rows.find((row) => row.rule === 'current');
  const delta = (value: number | null, base: number | null | undefined) =>
    value == null || base == null ? null : value - base;

  return (
    <div className="Hour_Tab_Grid">
      <Hour_Panel
        wide
        title={t('trading.sessionWorldTitle')}
        note={t('trading.sessionWorldNote')}
        help={t('trading.sessionWorldHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourEntryCol_session')}</th>
                <th>{t('trading.sessionCol_utc')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_win')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_stops')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_expectancy')}</th>
                <th className="Numeric">{t('trading.sessionCol_volatility')}</th>
              </tr>
            </thead>
            <tbody>
              {sessionWorld.sessions.map((row) => (
                <tr key={row.session} className={row.members.length > 1 ? 'Session_Overlap' : undefined}>
                  <td>{format.session(row.members)}</td>
                  <td>{format.utcHours(row.utc)}</td>
                  <td className="Numeric">{count(row.n)}</td>
                  <td className="Numeric">{format.pct(row.win)}</td>
                  <td className="Numeric">{count(row.stops)}</td>
                  <td className={`Numeric ${format.tone(row.pnl)}`}>{format.money(row.pnl)}</td>
                  <td className={`Numeric ${format.tone(row.expectancy)}`}>{format.money(row.expectancy)}</td>
                  <td className="Numeric">{format.pctN(row.volatility, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>

      <Hour_Panel
        wide
        title={t('trading.sessionEdgesTitle')}
        note={t('trading.sessionEdgesNote')}
        help={t('trading.sessionEdgesHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourEntryCol_session')}</th>
                <th className="Numeric">{t('trading.sessionCol_first')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
                <th className="Numeric">{t('trading.sessionCol_last')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_pnl')}</th>
                <th className="Numeric">{t('trading.sessionCol_rest')}</th>
              </tr>
            </thead>
            <tbody>
              {sessionWorld.edges.map((row) => (
                <tr key={row.session}>
                  <td>
                    {t('trading.sessionEdgeName', {
                      session: format.session([row.session]),
                      first: hourLabel(row.first),
                      last: hourLabel(row.last),
                    })}
                  </td>
                  <td className="Numeric">{count(row.firstN)}</td>
                  <td className={`Numeric ${format.tone(row.firstPnl)}`}>{format.money(row.firstPnl)}</td>
                  <td className="Numeric">{count(row.lastN)}</td>
                  <td className={`Numeric ${format.tone(row.lastPnl)}`}>{format.money(row.lastPnl)}</td>
                  <td className={`Numeric ${format.tone(row.restPnl)}`}>{format.money(row.restPnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>

      {rules && (
        <Hour_Panel
          wide
          title={t('trading.sessionRulesTitle')}
          note={t(rules.outOfSample ? 'trading.sessionRulesNote' : 'trading.sessionRulesNoteNoSample')}
          help={t('trading.sessionRulesHelp')}
        >
          <div className="Factsheet_Table_Scroll">
            <table className="Factsheet_Table Hour_Entry_Table">
              <thead>
                <tr>
                  <th>{t('trading.sessionCol_rule')}</th>
                  <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
                  <th className="Numeric">{t('trading.sessionCol_return')}</th>
                  <th className="Numeric">{t('trading.sessionCol_delta')}</th>
                  <th className="Numeric">{t('trading.sessionCol_maxDd')}</th>
                  {rules.outOfSample && <th className="Numeric">{t('trading.sessionCol_out')}</th>}
                  {rules.outOfSample && <th className="Numeric">{t('trading.sessionCol_deltaOut')}</th>}
                </tr>
              </thead>
              <tbody>
                {rules.rows.map((row) => {
                  const isCurrent = row.rule === 'current';
                  const gap = isCurrent ? null : delta(row.returnPct, current?.returnPct);
                  const gapOut = isCurrent ? null : delta(row.outPct, current?.outPct);
                  return (
                    <tr key={row.rule} className={isCurrent ? 'Session_Current' : undefined}>
                      <td>{t(`trading.sessionRule_${row.rule}`)}</td>
                      <td className="Numeric">{count(row.n)}</td>
                      <td className={`Numeric ${format.tone(row.returnPct)}`}>{format.signed(row.returnPct)}</td>
                      <td className={`Numeric ${format.tone(gap)}`}>{isCurrent ? '—' : format.pp(gap)}</td>
                      <td className={`Numeric ${row.maxDrawdownPct ? 'Negative' : ''}`}>
                        {format.signed(-row.maxDrawdownPct)}
                      </td>
                      {rules.outOfSample && (
                        <td className={`Numeric ${format.tone(row.outPct)}`}>{format.signed(row.outPct)}</td>
                      )}
                      {rules.outOfSample && (
                        <td className={`Numeric ${format.tone(gapOut)}`}>{isCurrent ? '—' : format.pp(gapOut)}</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Hour_Panel>
      )}
    </div>
  );
};

export default Session_World;
