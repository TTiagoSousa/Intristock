import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { localeOf } from '../../../../utils/locale';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  googleApi,
  isGoogleKind,
  useGoogleConnections,
  type Google_Connection,
  type Google_Kind,
} from '../../../../Hooks/Companies/useGoogle';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Apps_Shell, { type Apps_Company } from './Apps_Shell';
import Google_Connect_Button from './Google_Connect_Button';
import { useGoogleReturn } from './useGoogleReturn';
import { relativeTime } from './relativeTime';
import { CONNECTED_APPS, appsPath } from './appsCatalog';
import { connectionTone } from './connectionTone';
import * as Icon from '../../../../Imports/icons';

const Accounts_Body = ({ company, kind }: { company: Apps_Company; kind: Google_Kind }) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const navigate = useNavigate();
  const { setAlert } = useAlert();
  const { can } = useCompany();
  const canEdit = can('apps.connect');
  const { data, error, reload } = useGoogleConnections(company.id, kind);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Google_Connection | null>(null);
  useGoogleReturn(reload);
  const Mark = CONNECTED_APPS.find((app) => app.id === kind)?.icon ?? Icon.Google;

  const run = async (id: string, action: () => Promise<unknown>) => {
    setBusy(id);
    try {
      await action();
      reload();
      return true;
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const facts = (connection: Google_Connection) => {
    if (connection.status === 'error') return connection.lastError ?? t('connectedApps.statusError');
    if (kind !== 'gmail')
      return t('connectedApps.google.connectedOn', { date: new Date(connection.createdAt).toLocaleDateString(locale) });
    const rules = t('connectedApps.gmail.rulesCount', { count: connection.rulesCount });
    return connection.rulesRunAt
      ? `${rules} · ${t('connectedApps.gmail.lastRun', { when: relativeTime(connection.rulesRunAt, locale) })}`
      : rules;
  };

  return (
    <>
      <div className="Card App_Accounts">
        <div className="App_Accounts_Head">
          <span className="App_Mark Large" aria-hidden="true">
            <Mark />
          </span>
          <div className="App_Accounts_Title">
            <span className="App_Row_Name">{t(`connectedApps.apps.${kind}.name`)}</span>
            <span className="App_Row_Description">
              {!data
                ? t('common.loading')
                : data.length
                  ? t('connectedApps.accounts', { count: data.length })
                  : t('connectedApps.notConnected')}
            </span>
          </div>
          <div className="Connected_Apps_Actions">
            {kind === 'gmail' && data && data.length > 0 && (
              <Simple_Button
                text={t('connectedApps.gmail.allRules')}
                onClick={() => navigate(appsPath(company.slug, 'gmail/regras'))}
                variant="Ghost"
                auto
              />
            )}
            {canEdit && data && data.length > 0 && <Google_Connect_Button companyId={company.id} kind={kind} />}
          </div>
        </div>
        {error && <span className="Connected_Apps_Message Bad App_Accounts_Message">{error}</span>}

        {data && data.length === 0 && (
          <div className="App_Accounts_Empty">
            <span className="Empty_State_Title">{t('connectedApps.google.noAccounts')}</span>
            <span className="Empty_State_Text">{t('connectedApps.google.noAccountsText')}</span>
            {canEdit && <Google_Connect_Button companyId={company.id} kind={kind} />}
          </div>
        )}

        {data && data.length > 0 && (
          <div className="Apps_List">
            {data.map((connection) => (
              <div key={connection.id} className="App_Row Static">
                <Link className="App_Row_Text" to={appsPath(company.slug, `${kind}/${connection.id}`)}>
                  <span className="App_Row_Name">{connection.email}</span>
                  <span className={`App_Row_Description${connection.status === 'error' ? ' Bad' : ''}`}>
                    {facts(connection)}
                  </span>
                </Link>
                <span className={`Pill ${connectionTone(connection)}`}>
                  <span className="Dot" />
                  {t(`connectedApps.google.status_${connection.status}`)}
                </span>
                <div className="App_Row_Actions">
                  {kind === 'gmail' && (
                    <Simple_Button
                      text={t('connectedApps.gmail.rules')}
                      onClick={() => navigate(`${appsPath(company.slug, 'gmail/regras')}?account=${connection.id}`)}
                      variant="Ghost"
                      small
                      auto
                    />
                  )}
                  {canEdit && connection.status === 'error' && (
                    <Google_Connect_Button companyId={company.id} kind={kind} variant="Ghost" />
                  )}
                  {canEdit && connection.status !== 'error' && (
                    <Simple_Button
                      text={
                        connection.status === 'paused'
                          ? t('connectedApps.google.resume')
                          : t('connectedApps.google.pause')
                      }
                      onClick={() =>
                        void run(connection.id, () =>
                          googleApi.setPaused(company.id, connection.id, connection.status !== 'paused'),
                        )
                      }
                      disabled={busy !== null}
                      variant="Quiet"
                      small
                      auto
                    />
                  )}
                  {canEdit && (
                    <Simple_Button
                      text={t('connectedApps.google.disconnect')}
                      onClick={() => setDeleting(connection)}
                      variant="Quiet"
                      small
                      auto
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {deleting && (
        <Confirm_Popover
          title={t('connectedApps.google.disconnectTitle')}
          subtitle={deleting.email}
          message={t(
            kind === 'gmail' ? 'connectedApps.google.disconnectGmail' : 'connectedApps.google.disconnectConfirm',
          )}
          confirmText={t('connectedApps.google.disconnect')}
          busy={busy === deleting.id}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (await run(deleting.id, () => googleApi.disconnect(company.id, deleting.id))) setDeleting(null);
          }}
        />
      )}
    </>
  );
};

/** As contas Google de uma app (Gmail, Drive ou Tasks) da empresa: ligar, pausar, desligar e, no Gmail, as regras. */
const Google_Accounts = () => {
  const { kind } = useParams();
  const { slug } = useParams();
  if (!isGoogleKind(kind)) return <Navigate to={appsPath(slug ?? '')} replace />;
  return <Apps_Shell>{(company) => <Accounts_Body key={kind} company={company} kind={kind} />}</Apps_Shell>;
};

export default Google_Accounts;
