import { useTranslation } from 'react-i18next';
import type { Overview_Current, Overview_Key, Simulation_Run } from '../../../../Hooks/Trading/simulationRun';
import { entryLabel } from '../Trading_Simulator/labels';
import { entriesOf } from '../Trading_Simulator/simulationForm';
import Factsheet_Card from './Factsheet_Card';
import type { Tone } from './Factsheet_Card';
import Factsheet_Help from './Factsheet_Help';
import Overview_Equity from './Overview_Equity';
import Overview_Sparkline from './Overview_Sparkline';
import { moneyUnit, useFactsheetFormat } from './factsheetFormat';
import './Run_Summary.scss';

interface Props {
  run: Simulation_Run;
}

interface Card {
  key: Overview_Key;
  label: string;
  value: string;
  detail: string;
  tone?: Tone;
  // Como se escreve cada ponto da mini-linha (no tooltip)
  point: (value: number) => string;
}

interface Current_Card {
  key: string;
  label: string;
  value: string;
  detail: string;
  tone?: Tone;
}

// As posições abertas que cabem no texto do cartão; as outras vão num "+N"
const OPEN_SHOWN = 2;

/**
 * A Visão geral de uma simulação: os Números principais (12 cartões, cada um com a
 * mini-linha dele), o Estado atual (onde está o robô na última vela) e o capital
 * contra o buy & hold. O simulador
 * calcula tudo (a coluna `overview`); o ecrã só escreve e desenha.
 */
const Run_Summary = ({ run }: Props) => {
  const { t } = useTranslation();
  const unit = moneyUnit(run.instrument.quote);
  const f = useFactsheetFormat(unit);
  const overview = run.overview;

  if (!overview) {
    return (
      <div className="Page_Card">
        <div className="Card_Body">
          <span className="Simulator_Hint">{t('trading.overviewMissing')}</span>
        </div>
      </div>
    );
  }

  const c = overview.cards;
  const ticker = run.instrument.asset.ticker ?? run.instrument.symbol;
  const plain = (value: number | null) => (value == null ? '—' : `${f.number(value)} ${unit}`);
  const day = (ms: number) => new Date(ms).toLocaleDateString(f.language, { timeZone: 'UTC' });
  // O dia e a hora (UTC, como os dias do índice)
  const moment = (ms: number) =>
    new Date(ms).toLocaleString(f.language, {
      timeZone: 'UTC',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  const windows = overview.windows;

  const cards: Card[] = [
    {
      key: 'finalCapital',
      label: t('trading.overviewFinalCapital'),
      value: plain(c.finalCapital),
      detail: c.deposits
        ? t('trading.overviewInitialDeposits', { initial: plain(c.initialCapital), deposits: plain(c.deposits) })
        : t('trading.overviewInitial', { initial: plain(c.initialCapital) }),
      tone: c.finalCapital == null ? '' : f.tone(c.finalCapital - c.initialCapital - (c.deposits ?? 0)),
      point: plain,
    },
    {
      key: 'returnPct',
      label: t('trading.overviewReturn'),
      value: f.signedPercent(c.returnPct),
      detail: t('trading.overviewReturnDetail', { profit: f.money(c.netProfit), cagr: f.signedPercent(c.cagrPct) }),
      tone: f.tone(c.returnPct),
      point: (value) => f.signedPercent(value),
    },
    {
      key: 'buyHoldPct',
      label: t('trading.overviewBuyHold', { ticker }),
      value: f.signedPercent(c.buyHoldPct),
      detail: t('trading.overviewSamePeriod'),
      tone: f.tone(c.buyHoldPct),
      point: (value) => f.signedPercent(value),
    },
    {
      key: 'sharpe',
      label: t('trading.overviewSharpe'),
      value: f.number(c.sharpe, 2),
      detail: t('trading.overviewSortino', { value: f.number(c.sortino, 2) }),
      tone: f.tone(c.sharpe),
      point: (value) => f.number(value, 2),
    },
    {
      key: 'maxDrawdownPct',
      label: t('trading.overviewDrawdown'),
      value: f.percent(c.maxDrawdownPct),
      detail:
        c.drawdownDays == null
          ? t('trading.overviewCalmar', { value: f.number(c.calmar, 2) })
          : t('trading.overviewCalmarDays', { value: f.number(c.calmar, 2), count: Math.round(c.drawdownDays) }),
      tone: f.tone(c.maxDrawdownPct),
      point: (value) => f.percent(value),
    },
    {
      key: 'volatilityPct',
      label: t('trading.overviewVolatility'),
      value: f.percent(c.volatilityPct),
      detail: t('trading.overviewAnnualized'),
      point: (value) => f.percent(value),
    },
    {
      key: 'trades',
      label: t('trading.overviewTrades'),
      value: f.number(c.trades),
      detail: t('trading.overviewPerMonth', { value: f.number(c.tradesPerMonth, 1) }),
      point: (value) => f.number(value),
    },
    {
      key: 'winRate',
      label: t('trading.overviewWinRate'),
      value: f.percent(c.winRate),
      detail: t('trading.overviewPayoff', { value: f.number(c.payoff, 2) }),
      point: (value) => f.percent(value),
    },
    {
      key: 'profitFactor',
      label: t('trading.overviewProfitFactor'),
      value: f.number(c.profitFactor, 2),
      detail: t('trading.overviewExpectancy', { value: f.money(c.expectancy, 1) }),
      tone: c.profitFactor == null ? '' : f.tone(c.profitFactor - 1),
      point: (value) => f.number(value, 2),
    },
    {
      key: 'costs',
      label: t('trading.overviewCosts'),
      value: plain(c.costs),
      detail: t('trading.overviewCostsDetail'),
      point: plain,
    },
    {
      key: 'timeInMarketPct',
      label: t('trading.overviewTimeInMarket'),
      value: f.percent(c.timeInMarketPct, 0),
      detail: t('trading.overviewMaxPositions', { count: c.maxOpenPositions }),
      point: (value) => f.percent(value, 0),
    },
    {
      key: 'positiveDaysPct',
      label: t('trading.overviewPositiveDays'),
      value: f.percent(c.positiveDaysPct, 0),
      detail: t('trading.overviewOfDays', { count: c.days, days: f.number(c.days) }),
      point: (value) => f.percent(value, 0),
    },
  ];

  const current = overview.current;
  const entries = entriesOf(run.strategy);

  function buildCurrentCards(state: Overview_Current): Current_Card[] {
    const signal = state.lastSignal;
    const shown = state.open.slice(0, OPEN_SHOWN).map((position) => {
      const name = entryLabel(entries, position.entryRule, t);
      return position.r == null ? name : `${name} · ${f.r(position.r)}`;
    });
    const hidden = state.open.length - shown.length;
    const streakWon = state.streakKind === 'win';
    return [
      {
        key: 'drawdown',
        label: t('trading.overviewNowDrawdown'),
        value: f.percent(state.drawdownPct),
        detail:
          state.drawdownPct != null && state.drawdownPct < 0
            ? t('trading.overviewNowSince', { date: day(state.peakAt) })
            : t('trading.overviewNowAtHigh'),
        tone: state.drawdownPct != null && state.drawdownPct < 0 ? 'Negative' : 'Positive',
      },
      {
        key: 'sinceHigh',
        label: t('trading.overviewNowSinceHigh'),
        value: f.number(state.daysSinceHigh),
        detail:
          state.medianDrawdownDays == null
            ? t('trading.overviewNowNoSpells')
            : t('trading.overviewNowMedian', { value: f.number(state.medianDrawdownDays) }),
      },
      {
        key: 'streak',
        label: t('trading.overviewNowStreak'),
        value: state.streakKind
          ? t(streakWon ? 'trading.overviewNowWins' : 'trading.overviewNowLosses', { count: state.streak })
          : '—',
        detail: !state.streakKind
          ? t('trading.overviewNowNoTrades')
          : streakWon
            ? t('trading.overviewNowBestStreak', { count: state.bestWinStreak })
            : t('trading.overviewNowWorstStreak', { count: state.worstLossStreak }),
        tone: !state.streakKind ? '' : streakWon ? 'Positive' : 'Negative',
      },
      {
        key: 'open',
        label: t('trading.overviewNowOpen'),
        value: f.number(state.open.length),
        detail: state.open.length
          ? [...shown, ...(hidden > 0 ? [`+${hidden}`] : [])].join(' · ')
          : t('trading.overviewNowNoOpen'),
      },
      {
        key: 'signal',
        label: t('trading.overviewNowSignal'),
        value: signal ? moment(signal.time) : '—',
        detail: signal
          ? t(`trading.overviewNowSignal_${signal.outcome}`, {
              entry: entryLabel(entries, signal.rule, t),
              defaultValue: t('trading.overviewNowSignal_other'),
            })
          : t('trading.overviewNowNoSignal'),
      },
      {
        key: 'highs',
        label: t('trading.overviewNowHighs'),
        value: f.number(state.newHighs),
        detail:
          state.daysPerHigh == null
            ? t('trading.overviewNowNoHighs')
            : t('trading.overviewNowEvery', { count: Math.round(state.daysPerHigh) }),
      },
    ];
  }
  const currentCards = current ? buildCurrentCards(current) : [];

  return (
    <div className="Run_Summary">
      {/* Cada zona é um cartão: o cabeçalho numa faixa (o título e o que mede por baixo) e os cartões dentro */}
      <section className="Factsheet_Panel Overview_Section">
        <div className="Factsheet_Panel_Header">
          <div className="Overview_Section_Heading">
            <h3 className="Factsheet_Panel_Title Overview_Section_Title">
              {t('trading.overviewMainTitle')}
              <Factsheet_Help text={t('trading.overviewMainHelp')} />
            </h3>
            <p className="Factsheet_Panel_Note Overview_Section_Note">{t('trading.overviewMainHelp')}</p>
          </div>
        </div>
        <div className="Factsheet_Cards">
          {cards.map((card) => (
            <Factsheet_Card
              key={card.key}
              label={card.label}
              help={t(`trading.overviewLine_${card.key}`, windows)}
              value={card.value}
              detail={card.detail}
              tone={card.tone}
            >
              <Overview_Sparkline
                series={overview.series[card.key]}
                name={card.label}
                tone={card.tone}
                format={card.point}
                formatTime={day}
              />
            </Factsheet_Card>
          ))}
        </div>
      </section>

      {current && (
        <section className="Factsheet_Panel Overview_Section">
          <div className="Factsheet_Panel_Header">
            <div className="Overview_Section_Heading">
              <h3 className="Factsheet_Panel_Title Overview_Section_Title">
                {t('trading.overviewNowTitle')}
                <Factsheet_Help text={t('trading.overviewNowHelp')} />
              </h3>
              <p className="Factsheet_Panel_Note Overview_Section_Note">
                {t('trading.overviewNowNote', { date: moment(current.endAt) })}
              </p>
            </div>
          </div>
          <div className="Factsheet_Cards">
            {currentCards.map((card) => (
              <Factsheet_Card
                key={card.key}
                label={card.label}
                help={t(`trading.overviewNowHelp_${card.key}`)}
                value={card.value}
                detail={card.detail}
                tone={card.tone}
              />
            ))}
          </div>
        </section>
      )}

      {overview.equity && overview.equity.t.length > 1 && (
        <Overview_Equity
          equity={overview.equity}
          quote={run.instrument.quote}
          format={plain}
          language={f.language}
          ticker={ticker}
        />
      )}
    </div>
  );
};

export default Run_Summary;
