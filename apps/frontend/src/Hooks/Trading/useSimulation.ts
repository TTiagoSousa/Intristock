import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { usePageVisible } from '../usePageVisible';
import type { Simulation_Payload } from './simulationStrategy';
import { isActiveStatus, type Simulation_Run, type Simulation_Trade, type Trades_Options } from './simulationRun';

// Os tipos estão por área nos ficheiros ao lado; ficam também exportados daqui
export * from './simulationStrategy';
export * from './simulationRun';

// O simulador grava o progresso no máximo a cada meio segundo
const POLL_MS = 1000;

export const isRunActive = (run: Simulation_Run) => isActiveStatus(run.status);

const errorMessage = (error: unknown) => {
  const message = (error as { response?: { data?: { message?: string | string[] } } }).response?.data
    ?.message;
  return Array.isArray(message) ? message.join(', ') : (message ?? null);
};

/**
 * Uma simulação, acompanhada até acabar: enquanto está na fila ou a correr,
 * volta a pedir o estado a cada segundo.
 *
 * O "a carregar" é derivado (o id pedido ainda não é o da simulação que está
 * aqui) em vez de um setState dentro do efeito.
 */
export const useSimulationRun = (runId: string | null) => {
  const [run, setRun] = useState<Simulation_Run | null>(null);
  const [missingId, setMissingId] = useState<string | null>(null);
  // Sobe quando um pedido falha a meio (o backend a reiniciar): volta a pedir
  const [retry, setRetry] = useState(0);

  const current = run && run.id === runId ? run : null;
  // Com o separador escondido não se acompanha (ao voltar, pede outra vez)
  const visible = usePageVisible();

  useEffect(() => {
    if (!runId || missingId === runId) return;
    if (current && !isRunActive(current)) return;
    if (current && !visible) return;
    let cancelled = false;

    const timer = setTimeout(
      () => {
        http
          .get(End_Points.Simulation_Endpoint(runId))
          .then((response) => {
            if (!cancelled) setRun(response.data);
          })
          .catch(() => {
            if (cancelled) return;
            // Um id antigo no URL (de outro utilizador ou apagado); a meio, tenta outra vez
            if (!current) setMissingId(runId);
            else setRetry((value) => value + 1);
          });
      },
      current ? POLL_MS : 0,
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Cada resposta nova (current) volta a agendar o pedido seguinte
  }, [runId, current, missingId, retry, visible]);

  return {
    run: current,
    missing: Boolean(runId) && missingId === runId,
    loading: Boolean(runId) && !current && missingId !== runId,
  };
};

export const useCreateSimulation = () => {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async (payload: Simulation_Payload): Promise<Simulation_Run | null> => {
    setCreating(true);
    setError(null);
    try {
      const response = await http.post(End_Points.Simulations_Endpoint(), payload);
      return response.data;
    } catch (requestError) {
      setError(errorMessage(requestError));
      return null;
    } finally {
      setCreating(false);
    }
  };

  return { create, creating, error };
};

export const TRADES_PAGE_SIZE = 10;

// Os filtros dos trades: a entrada, a saída (stop_loss, take_profit, signal, signal:N, end…),
// o lado, ganhos ou perdas, abertos em [from, to[ (ISO) e o resultado em % entre dois valores
export interface Trades_Filter {
  entryRule?: number;
  exit?: string;
  side?: 'long' | 'short';
  result?: 'win' | 'loss';
  from?: string;
  to?: string;
  minPnlPct?: number;
  maxPnlPct?: number;
}

// Os números dos trades de um filtro (o Diário): os fechados contam para a win rate e a
// expectancy; os abertos são os que o motor fechou no fim (saída `end`)
export interface Trades_Summary {
  total: number;
  closed: number;
  wins: number;
  winRate: number | null;
  expectancyR: number | null;
  rTrades: number;
  open: { index: number; entryRule: number; side: 'long' | 'short'; r: number | null }[];
}

export const useTradesSummary = (runId: string | null, filter: Trades_Filter = {}) => {
  const key = runId ? `${runId}|${JSON.stringify(filter)}` : '';
  const [result, setResult] = useState<{ key: string; summary: Trades_Summary | null; failed: boolean }>({
    key: '',
    summary: null,
    failed: false,
  });

  useEffect(() => {
    if (!runId) return;
    let cancelled = false;

    http
      .get(End_Points.Simulation_Trades_Summary_Endpoint(runId), { params: filter })
      .then((response) => {
        if (!cancelled) setResult({ key, summary: response.data, failed: false });
      })
      .catch(() => {
        if (!cancelled) setResult({ key, summary: null, failed: true });
      });

    return () => {
      cancelled = true;
    };
    // A chave já resume o id e o filtro
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const fresh = result.key === key;
  return {
    summary: fresh ? result.summary : null,
    failed: fresh && result.failed,
    loading: Boolean(runId) && !fresh,
  };
};

// Os trades de uma simulação acabada, dez por página
export const useSimulationTrades = (
  runId: string | null,
  page: number,
  filter: Trades_Filter = {},
  options: Trades_Options = {},
) => {
  const pageSize = options.pageSize ?? TRADES_PAGE_SIZE;
  const order = options.order ?? 'asc';
  const sort = options.sort ?? 'index';
  const key = runId ? `${runId}|${page}|${JSON.stringify(filter)}|${pageSize}|${order}|${sort}` : '';
  const [result, setResult] = useState<{ key: string; items: Simulation_Trade[]; total: number }>({
    key: '',
    items: [],
    total: 0,
  });

  useEffect(() => {
    if (!runId) return;
    let cancelled = false;

    http
      .get(End_Points.Simulation_Trades_Endpoint(runId), {
        params: { skip: (page - 1) * pageSize, take: pageSize, order, sort, ...filter },
      })
      .then((response) => {
        if (!cancelled) setResult({ key, ...response.data });
      })
      .catch(() => {
        if (!cancelled) setResult({ key, items: [], total: 0 });
      });

    return () => {
      cancelled = true;
    };
    // A chave já resume o id, a página, o filtro, o tamanho e a ordem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const fresh = result.key === key;
  return {
    trades: fresh ? result.items : [],
    total: fresh ? result.total : 0,
    loading: Boolean(runId) && !fresh,
  };
};
