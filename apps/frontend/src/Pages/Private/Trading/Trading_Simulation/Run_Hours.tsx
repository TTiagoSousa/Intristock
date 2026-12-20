import { useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { HOURS_TABS, JOURNAL_TAB_PARAM, RUN_VIEW_PARAM, hoursTabOf } from '../Trading_Simulator/runTabs';
import type { Hours_Tab } from '../Trading_Simulator/runTabs';
import type { Simulation_Run } from '../../../../Hooks/Trading/simulationRun';
import Hour_By_Entry from './Hour_By_Entry';
import Hour_Entry from './Hour_Entry';
import Hour_Exit from './Hour_Exit';
import Hour_Map from './Hour_Map';
import type { Hour_Mode } from './Hour_Map';
import Hour_Night from './Hour_Night';
import { Hour_Notice } from './Hour_Panel';
import Hour_Ranking from './Hour_Ranking';
import Hour_Seasonality from './Hour_Seasonality';
import Hour_Weekday from './Hour_Weekday';
import { moneyUnit } from './factsheetFormat';
import './Run_Summary.scss';

/**
 * Os Horários de uma simulação, com os separadores em cima (no endereço, ?tab=): Hora × dia,
 * hora de entrada e de saída, por dia da semana, sazonalidade, noite, por entrada, eventos
 * macro e filtros sugeridos. A Hora × dia é o mapa da coluna `hourMap` e, por baixo, as 6
 * melhores e piores combinações (`hourRanking`), pela mesma hora; a Hora de entrada os
 * gráficos e a tabela da coluna `hourEntry`; a Hora de saída, Por dia da semana, a Sazonalidade,
 * a Noite e Por entrada os das colunas `hourExit`, `hourWeekday`, `hourSeasonality`, `hourNight`
 * e `hourByEntry`; os Eventos macro e os Filtros sugeridos, por agora, o cartão vazio.
 */
const Run_Hours = ({ run }: { run: Simulation_Run }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const tab = hoursTabOf(location.search);
  const [mode, setMode] = useState<Hour_Mode>('entry');
  const unit = moneyUnit(run.instrument.quote);

  const missing = <Hour_Notice text={t('trading.hourTabMissing')} />;
  const language = i18n.language;
  // Os separadores com um bloco do simulador (as simulações de antes não o têm)
  const others: Partial<Record<Hours_Tab, () => ReactNode>> = {
    exit: () =>
      run.hourExit ? <Hour_Exit key={language} hourExit={run.hourExit} unit={unit} language={language} /> : missing,
    weekday: () =>
      run.hourWeekday ? (
        <Hour_Weekday
          key={language}
          hourWeekday={run.hourWeekday}
          unit={unit}
          language={language}
          timeframe={run.timeframe}
        />
      ) : (
        missing
      ),
    seasonality: () =>
      run.hourSeasonality ? (
        <Hour_Seasonality
          key={language}
          hourSeasonality={run.hourSeasonality}
          unit={unit}
          language={language}
          asset={run.instrument.asset.ticker || run.instrument.symbol}
        />
      ) : (
        missing
      ),
    night: () =>
      run.hourNight ? (
        <Hour_Night
          key={language}
          hourNight={run.hourNight}
          unit={unit}
          language={language}
          timeframe={run.timeframe}
        />
      ) : (
        missing
      ),
    byEntry: () =>
      run.hourByEntry ? (
        <Hour_By_Entry key={language} hourByEntry={run.hourByEntry} unit={unit} language={language} />
      ) : (
        missing
      ),
  };
  const other = others[tab]?.();

  const changeTab = (next: Hours_Tab) =>
    navigate({ search: `?${RUN_VIEW_PARAM}=hours${next === 'grid' ? '' : `&${JOURNAL_TAB_PARAM}=${next}`}` });

  return (
    <div className={`Run_Summary${tab === 'grid' && run.hourMap ? ' Run_Hours_Fit' : ''}`}>
      <div className="Sim_Tabs" role="tablist" aria-label={t('trading.hoursTabs')}>
        {HOURS_TABS.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={tab === option}
            className={tab === option ? 'Active' : ''}
            onClick={() => changeTab(option)}
          >
            {t(`trading.hoursTab_${option}`)}
          </button>
        ))}
      </div>

      {tab === 'entry' ? (
        run.hourEntry ? (
          <Hour_Entry
            key={i18n.language}
            hourEntry={run.hourEntry}
            unit={unit}
            language={i18n.language}
            timeframe={run.timeframe}
          />
        ) : (
          <div className="Page_Card">
            <div className="Card_Body">
              <span className="Simulator_Hint">{t('trading.hourEntryMissing')}</span>
            </div>
          </div>
        )
      ) : tab !== 'grid' ? (
        (other ?? <div className="Page_Card Run_Empty" />)
      ) : (
        <>
          {run.hourMap ? (
            <Hour_Map hourMap={run.hourMap} unit={unit} language={i18n.language} mode={mode} onModeChange={setMode} />
          ) : (
            <div className="Page_Card">
              <div className="Card_Body">
                <span className="Simulator_Hint">{t('trading.hourMapMissing')}</span>
              </div>
            </div>
          )}
          {run.hourRanking && (
            <Hour_Ranking
              ranking={run.hourRanking}
              mode={mode}
              unit={unit}
              language={i18n.language}
              onFilters={() => changeTab('filters')}
            />
          )}
        </>
      )}
    </div>
  );
};

export default Run_Hours;
