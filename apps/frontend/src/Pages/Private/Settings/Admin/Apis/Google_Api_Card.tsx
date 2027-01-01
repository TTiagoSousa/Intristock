import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import { googleSettingsApi, type Google_Settings } from '../../../../../Hooks/Companies/useGoogle';
import Global_Input from '../../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import * as Icon from '../../../../../Imports/icons';

/**
 * O cliente OAuth do Google, com que as empresas ligam o Gmail, o Drive e o Tasks (Apps
 * ligadas). O segredo grava-se cifrado e nunca volta; o endereço de retorno é o que se
 * cola na consola do Google.
 */
const Google_Api_Card = () => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [saved, setSaved] = useState<Google_Settings | null>(null);
  const [clientId, setClientId] = useState('');
  const [secret, setSecret] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    googleSettingsApi
      .get()
      .then((data) => {
        setSaved(data);
        setClientId(data.clientId);
      })
      .catch((reason) => setError(getErrorMessage(reason)));
  }, []);

  const ready = Boolean(saved?.clientId && saved.hasSecret);
  const dirty = Boolean(saved) && (clientId.trim() !== saved?.clientId || secret.trim() !== '');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await googleSettingsApi.save({
        clientId: clientId.trim(),
        ...(secret.trim() ? { clientSecret: secret.trim() } : {}),
      });
      setSaved(data);
      setSecret('');
      setAlert({ open: true, message: t('connectedApps.oauth.saved'), type: 'success' });
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const copy = () => {
    if (!saved) return;
    void navigator.clipboard
      ?.writeText(saved.redirectUri)
      .then(() => setAlert({ open: true, message: t('connectedApps.oauth.copied'), type: 'success' }));
  };

  return (
    <form className={`Card Api_Card ${ready ? 'Online' : ''}`} onSubmit={(event) => void submit(event)}>
      <header className="Api_Card_Head">
        <span className="Api_Card_Icon" aria-hidden>
          <Icon.Google />
        </span>
        <div className="Api_Card_Title">
          <span className="Card_Title">{t('connectedApps.oauth.title')}</span>
          <span className="Api_Card_Provider">Google Cloud</span>
        </div>
        <span className={`Pill ${ready ? 'Ok' : ''} Api_Card_Status`}>
          <span className="Dot" />
          {ready ? t('connectedApps.oauth.ready') : t('connectedApps.oauth.missing')}
        </span>
      </header>
      <p className="Api_Card_Purpose">{t('connectedApps.oauth.purpose')}</p>

      <div className="Api_Card_Body">
        <div className="Api_Card_Section">
          <div className="Api_Field">
            <label htmlFor="google-client-id">{t('connectedApps.oauth.clientId')}</label>
            <Global_Input
              id="google-client-id"
              value={clientId}
              maxLength={200}
              autoComplete="off"
              placeholder="…apps.googleusercontent.com"
              onChange={(event) => setClientId(event.target.value)}
            />
          </div>
          <div className="Api_Field">
            <label htmlFor="google-client-secret">{t('connectedApps.oauth.secret')}</label>
            <Global_Input
              id="google-client-secret"
              type="password"
              value={secret}
              maxLength={200}
              autoComplete="off"
              placeholder={saved?.hasSecret ? t('connectedApps.oauth.secretKept') : ''}
              onChange={(event) => setSecret(event.target.value)}
            />
          </div>
        </div>
        <div className="Api_Card_Section">
          <div className="Api_Field">
            <label htmlFor="google-redirect">{t('connectedApps.oauth.redirect')}</label>
            <Global_Input id="google-redirect" value={saved?.redirectUri ?? ''} disabled />
            <span className="Api_Field_Hint">
              {t('connectedApps.oauth.redirectHint')}{' '}
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="Api_Card_Link"
              >
                {t('connectedApps.oauth.console')}
              </a>
            </span>
          </div>
          <div className="Api_Key_Add">
            <Simple_Button
              text={t('connectedApps.oauth.copy')}
              onClick={copy}
              disabled={!saved}
              variant="Ghost"
              small
              auto
            />
          </div>
        </div>
      </div>

      <footer className="Api_Card_Foot">
        <span className={`Api_Card_Foot_Hint ${error ? 'Dirty' : ''}`}>
          {error ?? t('connectedApps.oauth.footHint')}
        </span>
        <Simple_Button type="submit" text={t('common.save')} disabled={busy || !dirty || !clientId.trim()} small auto />
      </footer>
    </form>
  );
};

export default Google_Api_Card;
