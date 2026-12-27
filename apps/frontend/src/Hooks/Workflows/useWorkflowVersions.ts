import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { getErrorMessage } from '../useAsyncRequest';
import type { Workflow_Version } from './workflowTypes';

/** As versões guardadas de um workflow (as 30 últimas). */
export const useWorkflowVersions = (url: string | null) => {
  const [versions, setVersions] = useState<Workflow_Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(() => (url ? http.get<Workflow_Version[]>(url) : null), [url]);

  const load = useCallback(async () => {
    const pending = request();
    if (!pending) return;
    try {
      const response = await pending;
      setVersions(response.data);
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
        setVersions(response.data);
        setError(null);
      })
      .catch((reason: unknown) => alive && setError(getErrorMessage(reason)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [request]);

  return { versions, loading, error, reload: load };
};
