import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { localeOf } from '../../../../utils/locale';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  googleApi,
  isGoogleKind,
  useGoogleConnection,
  type Drive_Stats,
  type Gmail_Stats,
  type Google_Kind,
  type Tasks_Stats,
} from '../../../../Hooks/Companies/useGoogle';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Apps_Shell, { type Apps_Company } from './Apps_Shell';
import Google_Connect_Button from './Google_Connect_Button';
import Gmail_Run_Buttons from './Gmail_Run_Buttons';
import { connectionTone } from './connectionTone';
import { relativeTime } from './relativeTime';
import { CONNECTED_APPS, appsPath } from './appsCatalog';
import * as Icon from '../../../../Imports/icons';

const bytes = (value: number, locale: string) => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toLocaleString(locale, { maximumFractionDigits: unit ? 1 : 0 })} ${units[unit]}`;
};

const Account_Body = ({
  company,
  kind,
  connectionId,
}: {
  company: Apps_Company;
  kind: Google_Kind;
  connectionId: string;
}) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const navigate = useNavigate();
  const { setAlert } = useAlert();
  const { can } = useCompany();
  const canEdit = can('apps.connect');
  const { data, error, reload } = useGoogleConnection(company.id, connectionId);
  useBreadcrumbSegmentLabel(connectionId, data?.email);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const number = (value: number) => value.toLocaleString(locale);
  const Mark = CONNECTED_APPS.find((app) => app.id === kind)?.icon ?? Icon.Google;

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      return true;
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!data)
    return error ? (
      <span className="Connected_Apps_Message Bad">{error}</span>
    ) : (
      <span className="Connected_Apps_Message">{t('common.loading')}</span>
    );

  const stats: { label: string; value: string }[] = [
    { label: t('connectedApps.google.state'), value: t(`connectedApps.google.status_${data.status}`) },
  ];
  if (data.stats && kind === 'gmail') {
    const gmail = data.stats as Gmail_Stats;
    stats.push(
      { label: t('connectedApps.gmail.inbox'), value: number(gmail.inboxTotal) },
      { label: t('connectedApps.gmail.read'), value: number(gmail.inboxRead) },
      { label: t('connectedApps.gmail.allMail'), value: number(gmail.mailboxTotal) },
    );
  }
  if (kind === 'gmail') stats.push({ label: t('connectedApps.gmail.rules'), value: number(data.rulesCount) });
  if (data.stats && kind === 'drive') {
    const drive = data.stats as Drive_Stats;
    stats.push(
      { label: t('connectedApps.drive.used'), value: bytes(drive.usage, locale) },
      { label: t('connectedApps.drive.inDrive'), value: bytes(drive.usageInDrive, locale) },
      {
        label: t('connectedApps.drive.limit'),
        value: drive.limit ? bytes(drive.limit, locale) : t('connectedApps.drive.unlimited'),
      },
    );
  }
  const lists = kind === 'tasks' && data.stats ? (data.stats as Tasks_Stats).lists : null;
  if (lists) stats.push({ label: t('connectedApps.tasks.lists'), value: number(lists.length) });

  return (
    <>
      <div className="Card App_Accounts">
        <div className="App_Accounts_Head">
          <span className="App_Mark Large" aria-hidden="true">
            <Mark />
          </span>
          <div className="App_Accounts_Title">
            <span className="App_Row_Name">{data.email}</span>
            <span className="App_Row_Description">
              {kind === 'gmail' && data.rulesRunAt
                ? t('connectedApps.gmail.lastRun', { when: relativeTime(data.rulesRunAt, locale) })
                : t('connectedApps.google.connectedOn', { date: new Date(data.createdAt).toLocaleDateString(locale) })}
            </span>
          </div>
          <div className="Connected_Apps_Actions">
            {canEdit && (
              <>
                <Simple_Button
                  text={t('connectedApps.google.disconnect')}
                  onClick={() => setDeleting(true)}
                  variant="Quiet"
                  auto
                />
                {data.status === 'error' ? (
                  <Google_Connect_Button companyId={company.id} kind={kind} />
                ) : (
                  <Simple_Button
                    text={data.status === 'paused' ? t('connectedApps.google.resume') : t('connectedApps.google.pause')}
                    onClick={() =>
                      void act(() => googleApi.setPaused(company.id, data.id, data.status !== 'paused')).then(reload)
                    }
                    disabled={busy}
                    variant="Ghost"
                    auto
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {(data.lastError || data.statsError) && (
        <span className="Connected_Apps_Message Bad">{data.lastError ?? data.statsError}</span>
      )}

      <dl className="Card Account_Stats">
        {stats.map((stat) => (
          <div key={stat.label} className="Account_Stat">
            <dt>{stat.label}</dt>
            <dd className={stat.label === stats[0].label ? `Account_Stat_State ${connectionTone(data)}` : 'Num'}>
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      {kind === 'gmail' && (
        <div className="Card Account_Panel">
          <div className="Account_Panel_Text">
            <span className="Account_Panel_Title">{t('connectedApps.gmail.rulesTitle')}</span>
            <span className="Account_Panel_Sub">{t('connectedApps.gmail.rulesHint')}</span>
          </div>
          <div className="Connected_Apps_Actions">
            {canEdit && data.status === 'active' && (
              <Gmail_Run_Buttons companyId={company.id} connectionIds={[data.id]} onDone={reload} />
            )}
            <Simple_Button
              text={t('connectedApps.gmail.seeRules')}
              onClick={() => navigate(`${appsPath(company.slug, 'gmail/regras')}?account=${data.id}`)}
              auto
            />
          </div>
        </div>
      )}

      {lists && (
        <div className="Card Account_Panel Column">
          <span className="Account_Panel_Title">{t('connectedApps.tasks.lists')}</span>
          {lists.length === 0 ? (
            <span className="Account_Panel_Sub">{t('connectedApps.tasks.noLists')}</span>
          ) : (
            <ul className="Account_List">
              {lists.map((list) => (
                <li key={list.id}>
                  <span>{list.title}</span>
                  <code>{list.id}</code>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="Card Account_Panel">
        <div className="Account_Panel_Text">
          <span className="Account_Panel_Title">{t('connectedApps.google.workflowsTitle')}</span>
          <span className="Account_Panel_Sub">{t(`connectedApps.google.workflowsHint_${kind}`)}</span>
        </div>
        <Simple_Button
          text={t('connectedApps.google.openWorkflows')}
          onClick={() => navigate(`/Companies/${company.slug}/workflows`)}
          variant="Ghost"
          auto
        />
      </div>

      {deleting && (
        <Confirm_Popover
          title={t('connectedApps.google.disconnectTitle')}
          subtitle={data.email}
          message={t(
            kind === 'gmail' ? 'connectedApps.google.disconnectGmail' : 'connectedApps.google.disconnectConfirm',
          )}
          confirmText={t('connectedApps.google.disconnect')}
          busy={busy}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            if (await act(() => googleApi.disconnect(company.id, data.id))) navigate(appsPath(company.slug, kind));
          }}
        />
      )}
    </>
  );
};

/** A página de uma conta Google: o estado e os números vistos agora no Google e, no Gmail, as regras. */
const Google_Account = () => {
  const { kind, connectionId, slug } = useParams();
  if (!isGoogleKind(kind) || !connectionId) return <Navigate to={appsPath(slug ?? '')} replace />;
  return (
    <Apps_Shell>
      {(company) => <Account_Body key={connectionId} company={company} kind={kind} connectionId={connectionId} />}
    </Apps_Shell>
  );
};

export default Google_Account;
