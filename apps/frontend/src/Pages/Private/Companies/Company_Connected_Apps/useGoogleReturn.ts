import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../Contexts/Alert_Context';

/** O aviso do regresso do Google (`?google=ok|cancelled|…`), uma vez, e tira-o do endereço. */
export function useGoogleReturn(onConnected: () => void) {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [params, setParams] = useSearchParams();
  const result = params.get('google');
  useEffect(() => {
    if (!result) return;
    setAlert({
      open: true,
      message: t(`connectedApps.google.return_${result}`, { defaultValue: t('connectedApps.google.return_failed') }),
      type: result === 'ok' ? 'success' : result === 'cancelled' ? 'info' : 'error',
    });
    if (result === 'ok') onConnected();
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('google');
        return next;
      },
      { replace: true },
    );
  }, [result, setAlert, setParams, t, onConnected]);
}
