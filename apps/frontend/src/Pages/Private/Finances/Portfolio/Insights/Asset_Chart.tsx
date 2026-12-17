import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createTerminal } from 'openchartscandle/candlestick';
import type { Datafeed, Marker, Terminal, Trade } from 'openchartscandle/candlestick';
import 'openchartscandle/style.css';
import { useTheme } from '../../../../../Contexts/ThemeContext';
import { CHART_TIMEFRAMES, fetchCandleBlock } from '../../../../../Hooks/Trading/marketCandles';
import { readTheme, tokenReader } from '../../../../../Components/Charts/Candle_Chart/candleTheme';
import type { Asset_Detail } from '../../../../../Hooks/Finances/usePortfolioInsights';

// O Yahoo não tem velas de 3 minutos, 2 h nem 4 h
const STOCK_TIMEFRAMES = ['1', '5', '15', '30', '60', '1D', '1W'];
// O gráfico de um ativo guarda os desenhos e o tempo gráfico à parte dos das simulações
const STORAGE_KEY = 'intristock-asset-chart';

interface Asset_Chart_Props {
  market: NonNullable<Asset_Detail['market']>;
  markers: Asset_Detail['markers'];
  openPosition: Asset_Detail['openPosition'];
}

/**
 * O gráfico de velas de um ativo (a `openchartscandle`), com as velas do mercado de onde vem o preço — a corretora de
 * cripto ou o Yahoo — e as compras (seta para cima) e as vendas (para baixo) da pessoa marcadas ao preço delas.
 */
const Asset_Chart = ({ market, markers, openPosition }: Asset_Chart_Props) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stock = market.source === 'yahoo';
    const datafeed: Datafeed = {
      getSymbols: () => [
        {
          symbol: market.symbol,
          name: market.symbol,
          exchange: market.source.toUpperCase(),
          currency: market.quote,
          precision: 2,
        },
      ],
      getBars: (_symbol, timeframe, request) => fetchCandleBlock(market.instrumentId, timeframe, request),
      // Sem tempo real: a última vela atualiza ao voltar à página
      subscribeBars: () => () => {},
    };
    const terminal = createTerminal(container, {
      datafeed,
      symbol: market.symbol,
      timeframe: '1D',
      timeframes: stock ? STOCK_TIMEFRAMES : CHART_TIMEFRAMES,
      minimal: true,
      leftToolbar: false,
      legend: true,
      indicatorPicker: false,
      indicators: [],
      storageKey: STORAGE_KEY,
      theme: readTheme(container),
      // A posição aberta: a entrada ao custo médio e a linha até ao preço de agora, com o ganho
      tradeDisplay: { entries: true, exits: false, lines: true },
    });
    terminalRef.current = terminal;
    const offError = terminal.error.on(() => setFailed(true));
    const offLoading = terminal.loadingChanged.on((busy) => {
      if (busy) setFailed(false);
    });
    return () => {
      offError();
      offLoading();
      terminal.destroy();
      terminalRef.current = null;
    };
  }, [market.instrumentId, market.symbol, market.source, market.quote]);

  // As compras e as vendas, e de novo com o tema (as cores) — na frame seguinte, depois de o tema mudar no <html>
  useEffect(() => {
    const terminal = terminalRef.current;
    if (!terminal) return;
    let frame = 0;
    let cancelled = false;
    void terminal.ready.then(() => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        const container = containerRef.current;
        if (!container) return;
        terminal.applyTheme(readTheme(container));
        const token = tokenReader(container);
        terminal.chart.applyOptions({
          tradeColors: { long: token('long'), short: token('short'), profit: token('profit'), loss: token('loss') },
        });
        const position: Trade[] = openPosition
          ? [
              {
                id: 'position',
                side: 'long',
                entryTime: openPosition.since,
                entryPrice: openPosition.averagePrice,
                qty: openPosition.quantity,
                label: t('portfolio.chartPosition'),
              },
            ]
          : [];
        terminal.chart.setTrades(position);
        const list: Marker[] = markers.flatMap((marker) =>
          marker.price === null
            ? []
            : [
                {
                  time: marker.time,
                  price: marker.price,
                  // Um ponto no preço exato de cada compra e venda, sem texto (a quantidade está na tabela)
                  shape: 'circle',
                  color: marker.kind === 'buy' ? token('up') : token('down'),
                },
              ],
        );
        terminal.chart.setMarkers(list);
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [markers, openPosition, theme, t]);

  return (
    <div className="Portfolio_Asset_Chart">
      <div ref={containerRef} className="Portfolio_Asset_Chart_Canvas" />
      {failed && <span className="Portfolio_Asset_Chart_Error">{t('portfolio.chartFailed')}</span>}
    </div>
  );
};

export default Asset_Chart;
