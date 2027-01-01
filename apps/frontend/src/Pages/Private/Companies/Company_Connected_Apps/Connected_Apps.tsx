import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useTimeConnections } from '../../../../Hooks/Companies/useTimeTracking';
import { useGoogleConnections } from '../../../../Hooks/Companies/useGoogle';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import * as Icon from '../../../../Imports/icons';
import Apps_Shell, { type Apps_Company } from './Apps_Shell';
import { CONNECTED_APPS, appsPath } from './appsCatalog';

const plain = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const Apps_Body = ({ company }: { company: Apps_Company }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = useCompany();
  const showGoogle = can('apps.view', 'apps.connect');
  const showTime = can('timesheet.view', 'timesheet.manage');
  const google = useGoogleConnections(showGoogle ? company.id : undefined);
  const time = useTimeConnections(showTime ? company.id : undefined);
  const [search, setSearch] = useState('');

  const rows = useMemo(
    () =>
      CONNECTED_APPS.filter((app) => (app.google ? showGoogle : showTime)).map((app) => {
        const count = app.google
          ? google.data?.filter((connection) => connection.kind === app.id).length
          : time.data?.length;
        const broken = app.google
          ? google.data?.some((connection) => connection.kind === app.id && connection.status === 'error')
          : time.data?.some((connection) => connection.status === 'error');
        return {
          ...app,
          name: t(`connectedApps.apps.${app.id}.name`),
          description: t(`connectedApps.apps.${app.id}.description`),
          count,
          broken: Boolean(broken),
        };
      }),
    [google.data, time.data, showGoogle, showTime, t],
  );
  const query = plain(search.trim());
  const visible = rows.filter((row) => !query || plain(`${row.name} ${row.description}`).includes(query));

  return (
    <>
      <div className="Page_Head">
        <div>
          <h1>{t('connectedApps.title')}</h1>
          <div className="Page_Head_Sub">{t('connectedApps.subtitle')}</div>
        </div>
      </div>
      <div className="Connected_Apps_Search">
        <Global_Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('connectedApps.search')}
          icon={Icon.Search}
        />
      </div>
      {(google.error || time.error) && <span className="Connected_Apps_Message Bad">{google.error ?? time.error}</span>}
      <div className="Card Apps_List">
        {visible.length === 0 ? (
          <span className="Connected_Apps_Message">{t('connectedApps.noResults')}</span>
        ) : (
          visible.map((row) => (
            <button
              key={row.id}
              type="button"
              className="App_Row"
              onClick={() => navigate(appsPath(company.slug, row.id))}
            >
              <span className="App_Mark" aria-hidden="true">
                <row.icon />
              </span>
              <span className="App_Row_Text">
                <span className="App_Row_Name">{row.name}</span>
                <span className="App_Row_Description">{row.description}</span>
              </span>
              <span className={`App_Row_Status${row.count ? ' On' : ''}${row.broken ? ' Bad' : ''}`}>
                {row.count === undefined
                  ? ''
                  : row.broken
                    ? t('connectedApps.statusError')
                    : row.count
                      ? t('connectedApps.accounts', { count: row.count })
                      : t('connectedApps.notConnected')}
              </span>
              <span className="App_Row_Chevron" aria-hidden="true">
                <Icon.Chevron_Right />
              </span>
            </button>
          ))
        )}
      </div>
    </>
  );
};

/** Definições → Apps ligadas: uma linha por app (Gmail, Drive, Tasks, solidtime), com as contas ligadas de cada uma. */
const Connected_Apps = () => <Apps_Shell>{(company) => <Apps_Body company={company} />}</Apps_Shell>;

export default Connected_Apps;
