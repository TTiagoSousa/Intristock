import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import i18n from '../i18n/i18n';
import { useAlert } from '../Contexts/Alert_Context';
import { formatDateOnly } from '../utils/dates';
import { localeOf } from '../utils/locale';

// A mensagem do backend (também a do limite de pedidos, 429, e a do CSRF, 403/415);
// a validação dá uma lista, que se junta. Sem nenhuma, um texto na língua da app.
export const getErrorMessage = (error: any): string => {
  const data = error?.response?.data;
  // O fecho de períodos: uma frase clara, com o dia na língua da app
  if (data?.code === 'PERIOD_LOCKED' && typeof data.lockedUntil === 'string') {
    return i18n.t('errors.periodLocked', { date: formatDateOnly(data.lockedUntil, localeOf(i18n.language)) });
  }
  const message = data?.message;
  if (Array.isArray(message) && message.length) return message.join('; ');
  if (typeof message === 'string' && message) return message;
  if (error?.response?.status === 429) return i18n.t('errors.tooManyRequests');
  return error?.message || i18n.t('errors.generic');
};

// Um pedido cancelado (outro mais recente ou a página saiu) não é um erro
export const isCanceled = (error: unknown) =>
  axios.isCancel(error) || (error instanceof DOMException && error.name === 'AbortError');

export const useAsyncRequest = (initialLoading = false) => {
  const [loading, setLoading] = useState(initialLoading);
  const { setAlert } = useAlert();
  // O pedido do `runLatest` em curso: um novo cancela-o (outra empresa, outro filtro)
  const latest = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      latest.current?.abort();
      latest.current = null;
    },
    [],
  );

  const run = async <T,>(request: () => Promise<T>): Promise<T | undefined> => {
    setLoading(true);

    try {
      return await request();
    } catch (error) {
      if (!isCanceled(error)) setAlert({ open: true, message: getErrorMessage(error), type: 'error' });
      return undefined;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Como o `run`, mas só vale a resposta do último: o anterior é cancelado
   * (o `signal` vai no pedido) e, se responder na mesma, dá `undefined`. Para
   * as leituras que dependem do que está escolhido (a empresa, os filtros), para
   * a resposta de antes não pisar a de agora.
   */
  const runLatest = async <T,>(request: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> => {
    latest.current?.abort();
    const controller = new AbortController();
    latest.current = controller;
    setLoading(true);

    try {
      const result = await request(controller.signal);
      return controller.signal.aborted ? undefined : result;
    } catch (error) {
      if (!controller.signal.aborted && !isCanceled(error)) {
        setAlert({ open: true, message: getErrorMessage(error), type: 'error' });
      }
      return undefined;
    } finally {
      if (latest.current === controller) {
        latest.current = null;
        setLoading(false);
      }
    }
  };

  return { loading, run, runLatest };
};
