import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { googleApi } from '../../../../Hooks/Companies/useGoogle';
import { appsPath } from './appsCatalog';
import './Connected_Apps.scss';

/**
 * O regresso do consentimento do Google: passa o código ao backend (com a sessão de quem
 * ligou) e volta à app da empresa com o resultado (`?google=ok|cancelled|failed|…`).
 */
const Google_Callback = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sent = useRef(false);

  useEffect(() => {
    // Uma vez só: o código do Google não se troca duas vezes
    if (sent.current) return;
    sent.current = true;
    const state = params.get('state') ?? '';
    const back = (path: string) => navigate(path, { replace: true });
    if (!state) {
      back('/Dashboard');
      return;
    }
    googleApi
      .callback({
        state,
        ...(params.get('code') ? { code: params.get('code')! } : {}),
        ...(params.get('error') ? { error: params.get('error')! } : {}),
      })
      .then((result) => {
        if (!result.companySlug || !result.kind) return back('/Dashboard');
        back(`${appsPath(result.companySlug, result.kind)}?google=${result.error ?? 'ok'}`);
      })
      .catch(() => back('/Dashboard'));
  }, [navigate, params]);

  return (
    <div className="Connected_Apps">
      <span className="Connected_Apps_Message">{t('connectedApps.google.finishing')}</span>
    </div>
  );
};

export default Google_Callback;
