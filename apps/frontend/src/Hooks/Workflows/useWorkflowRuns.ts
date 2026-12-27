import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { useVisibleInterval } from '../useVisibleInterval';
import { getErrorMessage } from '../useAsyncRequest';
import { isActiveRun, type Run_Page } from './workflowTypes';

const EMPTY: Run_Page = { runs: [], total: 0, page: 1, take: 20 };
/** Com execuções por acabar a lista volta a pedir de tanto em tanto. */
const POLL_MS = 4000;

/** As execuções (de um workflow ou da empresa), às páginas, com o filtro do estado. */
export const useWorkflowRuns = (url: string | null, page: number, status: string, workflowId = '') => {
  const [data, setData] = useState<Run_Page>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(
    () =>
      url
        ? http.get<Run_Page>(url, {
            params: { page, ...(status ? { status } : {}), ...(workflowId ? { workflowId } : {}) },
          })
        : null,
    [url, page, status, workflowId],
  );

  const load = useCallback(async () => {
    const pending = request();
    if (!pending) return;
    try {
      const response = await pending;
      setData(response.data);
      setError(null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    let alive = true;
    request()
      ?.then((response) => {
        if (!alive) return;
        setData(response.data);
        setError(null);
      })
      .catch((reason: unknown) => alive && setError(getErrorMessage(reason)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [request]);

  useVisibleInterval(load, data.runs.some((run) => isActiveRun(run.status)) ? POLL_MS : null);

  return { ...data, loading, error, reload: load };
};
