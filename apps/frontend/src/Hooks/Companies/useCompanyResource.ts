import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { getErrorMessage } from '../useAsyncRequest';

/**
 * Uma leitura simples de um recurso da empresa (as faturas, os recorrentes, os orçamentos): o
 * pedido volta a ir quando o endereço ou os parâmetros mudam e com `reload`. Sem endereço
 * (sem permissão, sem empresa), não pede nada. Uma resposta de um pedido antigo é ignorada;
 * enquanto a do pedido atual não chega, `loading` (os dados de antes ficam à vista).
 */
export const useCompanyResource = <T>(url: string | null | undefined, params?: Record<string, unknown>) => {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null } | null>(null);
  const [version, setVersion] = useState(0);
  const paramsKey = JSON.stringify(params ?? {});
  const requestKey = `${url ?? ''}|${paramsKey}|${version}`;

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    http
      .get<T>(url, { params: JSON.parse(paramsKey) })
      .then((response) => {
        if (!cancelled) setState({ key: requestKey, data: response.data, error: null });
      })
      .catch((reason) => {
        if (!cancelled)
          setState((current) => ({ key: requestKey, data: current?.data ?? null, error: getErrorMessage(reason) }));
      });
    return () => {
      cancelled = true;
    };
  }, [url, paramsKey, requestKey]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  return {
    data: url ? (state?.data ?? null) : null,
    error: url && state?.key === requestKey ? state.error : null,
    loading: Boolean(url) && state?.key !== requestKey,
    reload,
  };
};
