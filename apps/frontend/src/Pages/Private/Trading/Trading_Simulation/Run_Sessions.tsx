import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { JOURNAL_TAB_PARAM, RUN_VIEW_PARAM, SESSIONS_TABS, sessionsTabOf } from '../Trading_Simulator/runTabs';
import type { Sessions_Tab } from '../Trading_Simulator/runTabs';
import type { Simulation_Run } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Notice } from './Hour_Panel';
import Session_Liquidity from './Session_Liquidity';
import Session_Moments from './Session_Moments';
import Session_Weekend from './Session_Weekend';
import Session_Work from './Session_Work';
import Session_World from './Session_World';
import { moneyUnit } from './factsheetFormat';
import './Run_Summary.scss';

/**
 * As Sessões e gaps de uma simulação, com os separadores em cima (no endereço, ?tab=): Sessões
 * mundiais, Momentos-chave, Horário de trabalho, Fins de semana e gaps e Liquidez, das colunas
 * `sessionWorld`, `sessionMoments`, `sessionWork`, `sessionWeekend` e `sessionLiquidity`. As
 * simulações de antes não as têm: um aviso para simular outra vez.
 */
const Run_Sessions = ({ run }: { run: Simulation_Run }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const tab = sessionsTabOf(location.search);
  const unit = moneyUnit(run.instrument.quote);
  const language = i18n.language;
  const missing = <Hour_Notice text={t('trading.hourTabMissing')} />;

  const views: Record<Sessions_Tab, () => ReactNode> = {
    world: () =>
      run.sessionWorld ? (
        <Session_World key={language} sessionWorld={run.sessionWorld} unit={unit} language={language} />
      ) : (
        missing
      ),
    moments: () =>
      run.sessionMoments ? (
        <Session_Moments key={language} sessionMoments={run.sessionMoments} unit={unit} language={language} />
      ) : (
        missing
      ),
    work: () =>
      run.sessionWork ? (
        <Session_Work key={language} sessionWork={run.sessionWork} unit={unit} language={language} />
      ) : (
        missing
      ),
    weekend: () =>
      run.sessionWeekend ? (
        <Session_Weekend key={language} sessionWeekend={run.sessionWeekend} unit={unit} language={language} />
      ) : (
        missing
      ),
    liquidity: () =>
      run.sessionLiquidity ? (
        <Session_Liquidity
          key={language}
          sessionLiquidity={run.sessionLiquidity}
          unit={unit}
          language={language}
          asset={run.instrument.symbol}
        />
      ) : (
        missing
      ),
  };

  const changeTab = (next: Sessions_Tab) =>
    navigate({ search: `?${RUN_VIEW_PARAM}=sessions${next === 'world' ? '' : `&${JOURNAL_TAB_PARAM}=${next}`}` });

  return (
    <div className="Run_Summary">
      <div className="Sim_Tabs" role="tablist" aria-label={t('trading.sessionsTabs')}>
        {SESSIONS_TABS.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={tab === option}
            className={tab === option ? 'Active' : ''}
            onClick={() => changeTab(option)}
          >
            {t(`trading.sessionsTab_${option}`)}
          </button>
        ))}
      </div>
      {views[tab]()}
    </div>
  );
};

export default Run_Sessions;
