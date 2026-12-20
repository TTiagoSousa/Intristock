import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useTradesSummary } from '../../../../Hooks/Trading/useSimulation';
import type { Simulation_Run, Trades_Filter, Trades_Summary } from '../../../../Hooks/Trading/useSimulation';
import { entryLabel } from '../Trading_Simulator/labels';
import { JOURNAL_TABS, JOURNAL_TAB_PARAM, RUN_VIEW_PARAM, journalTabOf } from '../Trading_Simulator/runTabs';
import type { Journal_Tab } from '../Trading_Simulator/runTabs';
import { entriesOf } from '../Trading_Simulator/simulationForm';
import Factsheet_Card from './Factsheet_Card';
import type { Tone } from './Factsheet_Card';
import Factsheet_Help from './Factsheet_Help';
import { moneyUnit, useFactsheetFormat } from './factsheetFormat';
import './Run_Summary.scss';

interface Props {
  run: Simulation_Run;
}

interface Card {
  key: string;
  label: string;
  help: string;
  value: string;
  detail: string;
  tone?: Tone;
}

// O filtro dos trades ainda não existe: por agora contam todos
const NO_FILTER: Trades_Filter = {};

/**
 * O Diário dos trades de uma simulação, com três separadores em cima (no endereço,
 * ?tab=): a Lista, Repetir trade e Melhores e piores. Os números vêm do backend
 * (`trades/summary`, com os filtros da lista); o ecrã só os escreve.
 */
const Run_Journal = ({ run }: Props) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const tab = journalTabOf(location.search);

  const changeTab = (next: Journal_Tab) =>
    navigate({
      search: `?${RUN_VIEW_PARAM}=journal${next === 'list' ? '' : `&${JOURNAL_TAB_PARAM}=${next}`}`,
    });

  return (
    <div className="Run_Summary">
      <div className="Sim_Tabs" role="tablist" aria-label={t('trading.journalTabs')}>
        {JOURNAL_TABS.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={tab === option}
            className={tab === option ? 'Active' : ''}
            onClick={() => changeTab(option)}
          >
            {t(`trading.journalTab_${option}`)}
          </button>
        ))}
      </div>

      {tab === 'list' ? <Journal_List run={run} /> : <div className="Page_Card Run_Empty" />}
    </div>
  );
};

// A Lista: por agora a zona dos números dos trades do filtro
const Journal_List = ({ run }: Props) => {
  const { t } = useTranslation();
  const f = useFactsheetFormat(moneyUnit(run.instrument.quote));
  const { summary, failed } = useTradesSummary(run.id, NO_FILTER);

  const buildCards = (data: Trades_Summary): Card[] => {
    const entries = entriesOf(run.strategy);
    // As entradas dos abertos, cada uma uma vez, pela ordem em que abriram
    const openEntries = [...new Set(data.open.map((trade) => trade.entryRule))].map((rule) =>
      entryLabel(entries, rule, t),
    );
    return [
      {
        key: 'trades',
        label: t('trading.journalTrades'),
        help: t('trading.journalTradesHelp'),
        value: f.number(data.total),
        detail: t('trading.journalTradesAll'),
      },
      {
        key: 'winRate',
        label: t('trading.journalWinRate'),
        help: t('trading.journalWinRateHelp'),
        value: f.percent(data.winRate, 0),
        detail: t('trading.journalWinRateDetail', { count: data.closed, wins: f.number(data.wins) }),
      },
      {
        key: 'expectancy',
        label: t('trading.journalExpectancy'),
        help: t('trading.journalExpectancyHelp'),
        value: f.r(data.expectancyR),
        detail:
          data.rTrades > 0
            ? t('trading.journalExpectancyDetail', { count: data.rTrades })
            : t('trading.journalExpectancyNone'),
        tone: f.tone(data.expectancyR),
      },
      {
        key: 'open',
        label: t('trading.journalOpen'),
        help: t('trading.journalOpenHelp'),
        value: f.number(data.open.length),
        detail: openEntries.length > 0 ? openEntries.join(', ') : t('trading.journalOpenNone'),
      },
    ];
  };

  return (
    <section className="Factsheet_Panel Overview_Section">
      <div className="Factsheet_Panel_Header">
        <div className="Overview_Section_Heading">
          <h3 className="Factsheet_Panel_Title Overview_Section_Title">
            {t('trading.journalFilterTitle')}
            <Factsheet_Help text={t('trading.journalFilterHelp')} />
          </h3>
          <p className="Factsheet_Panel_Note Overview_Section_Note">{t('trading.journalFilterNote')}</p>
        </div>
      </div>
      {failed ? (
        <div className="Card_Body">
          <span className="Simulator_Error">{t('trading.journalFilterError')}</span>
        </div>
      ) : (
        <div className="Factsheet_Cards">
          {summary &&
            buildCards(summary).map((card) => (
              <Factsheet_Card
                key={card.key}
                label={card.label}
                help={card.help}
                value={card.value}
                detail={card.detail}
                tone={card.tone}
              />
            ))}
        </div>
      )}
    </section>
  );
};

export default Run_Journal;
