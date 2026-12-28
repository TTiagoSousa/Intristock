import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { useVisibleInterval } from '../useVisibleInterval';
import { getErrorMessage } from '../useAsyncRequest';
import { isActiveRun, type Run_Detail } from './workflowTypes';

const POLL_MS = 2000;

/** Uma execução com os passos; enquanto não acaba, volta a pedir. */
export const useWorkflowRun = (url: string | null) => {
  const [run, setRun] = useState<Run_Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(() => (url ? http.get<Run_Detail>(url) : null), [url]);

  const load = useCallback(async () => {
    const pending = request();
    if (!pending) return;
    try {
      const response = await pending;
      setRun(response.data);
      setError(null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    }
  }, [request]);

  useEffect(() => {
    let alive = true;
    request()
      ?.then((response) => {
        if (!alive) return;
        setRun(response.data);
        setError(null);
      })
      .catch((reason: unknown) => alive && setError(getErrorMessage(reason)));
    return () => {
      alive = false;
    };
  }, [request]);

  useVisibleInterval(load, run && isActiveRun(run.status) ? POLL_MS : null);

  // Repete a partir do passo que falhou (os que correram bem passam como estavam)
  const retry = async () => (await http.post<{ id: string }>(`${url}/retry`)).data;
  // Corre outra vez desde o gatilho, com os mesmos dados
  const rerun = async () => (await http.post<{ id: string }>(`${url}/rerun`)).data;
  // A que está parada num «Esperar» continua já
  const resume = async () => {
    await http.post(`${url}/resume`);
    await load();
  };
  const cancel = async () => {
    await http.post(`${url}/cancel`);
    await load();
  };

  return { run, error, reload: load, retry, rerun, resume, cancel };
};
