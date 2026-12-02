import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { usePageVisible } from '../usePageVisible';
import type { Simulation_Trade } from './useSimulation';

// Um trade como o gráfico o desenha
export type Chart_Trade = Pick<
  Simulation_Trade,
  | 'index'
  | 'entryRule'
  | 'side'
  | 'entryTime'
  | 'entryPrice'
  | 'exitTime'
  | 'exitPrice'
  | 'exitReason'
  | 'exitRule'
  | 'quantity'
  | 'pnlPct'
  | 'partials'
  | 'adds'
  | 'stopMoves'
>;

// Depois de um pedido falhado, quanto se espera para tentar outra vez
const RETRY_MS = 5000;

// As velas não vêm aqui: o gráfico pede-as aos blocos (marketCandles)
export interface Simulation_Chart {
  trades: Chart_Trade[];
}

/**
 * Os trades de uma simulação, todos, para o gráfico. O "a carregar" é derivado
 * (o que está carregado é de outra simulação) em vez de um setState dentro do
 * efeito.
 */
// Sem simulação (null, o gráfico de um teste ao vivo), não se pede nada
export const useSimulationChart = (runId: string | null) => {
  const [result, setResult] = useState<{ runId: string; chart: Simulation_Chart | null; failed: boolean } | null>(null);
  // Sobe quando o pedido falha: tenta outra vez daí a pouco (com o separador à vista)
  const [retry, setRetry] = useState(0);
  const visible = usePageVisible();
  const done = result?.runId === runId && !result.failed;
  const failedHere = result?.runId === runId && result.failed;

  useEffect(() => {
    if (!runId || done) return;
    if (failedHere && !visible) return;
    let cancelled = false;
    const timer = setTimeout(
      () => {
        http
          .get<Simulation_Chart>(End_Points.Simulation_Chart_Endpoint(runId))
          .then((response) => {
            if (!cancelled) setResult({ runId, chart: response.data, failed: false });
          })
          .catch(() => {
            if (cancelled) return;
            // Fica o que já havia desta simulação
            setResult((previous) => ({
              runId,
              chart: previous?.runId === runId ? previous.chart : null,
              failed: true,
            }));
            setRetry((value) => value + 1);
          });
      },
      failedHere ? RETRY_MS : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [runId, done, failedHere, retry, visible]);

  const current = result?.runId === runId ? result : null;
  return {
    chart: current?.chart ?? null,
    loading: !current,
    failed: current !== null && current.failed && current.chart === null,
  };
};
