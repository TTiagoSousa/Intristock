import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { localeOf } from '../../../../utils/locale';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { timeTrackingApi, useTimeConnections, type Time_Connection } from '../../../../Hooks/Companies/useTimeTracking';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import * as Icon from '../../../../Imports/icons';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Time_Connection_Popover from './Time_Connection_Popover';
import Time_Tracking_Shell from './Time_Tracking_Shell';
import Github_Connections from '../Company_Software/Github/Github_Connections';

const INTERVALS = [1, 24, 168] as const;

const Connections_Body = ({ company }: { company: { id: string } }) => {
  const { t, i18n } = useTranslation();
  const groupId = useId();
  const { setAlert } = useAlert();
  const locale = localeOf(i18n.language);
  // Quem só vê o banco de horas vê as ligações, sem as gerir
  const { can, activeModules } = useCompany();
  const canManage = can('timesheet.manage');
  // A página também é a do GitHub (módulo `software`): o solidtime só a quem vê o banco de horas
  const showTime = can('timesheet.view', 'timesheet.manage');
  const showGithub =
    can('software.view', 'software.edit') && activeModules.some((m) => m.module.name === 'software');
  const { data, error, reload } = useTimeConnections(showTime ? company.id : undefined);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Time_Connection | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // As ligações abertas: fechadas só se vê o cabeçalho (a app e o estado)
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // O dia de importação escrito em cada ligação, antes de o gravar
  const [importDrafts, setImportDrafts] = useState<Record<string, string>>({});
  const importOf = (connection: Time_Connection) =>
    importDrafts[connection.id] ?? (connection.importFrom ? connection.importFrom.slice(0, 10) : '');
  const saveImport = async (connection: Time_Connection) => {
    const value = importOf(connection);
    const ok = await run(
      connection.id,
      () => timeTrackingApi.updateConnection(company.id, connection.id, { importFrom: value || null }),
      t('timeTracking.importFromSaved'),
    );
    if (ok)
      setImportDrafts((current) => {
        const next = { ...current };
        delete next[connection.id];
        return next;
      });
  };
  // O intervalo escolhido fica marcado logo, antes da resposta (e volta atrás se
  // falhar); vale até chegarem as ligações outra vez (`seen`, os dados de então)
  const [intervals, setIntervals] = useState<{ seen: typeof data; values: Record<string, number> }>({
    seen: data,
    values: {},
  });
  const pendingInterval = (id: string) => (intervals.seen === data ? intervals.values[id] : undefined);

  const chooseInterval = async (id: string, hours: number) => {
    setIntervals((current) => ({
      seen: data,
      values: { ...(current.seen === data ? current.values : {}), [id]: hours },
    }));
    const ok = await run(id, () => timeTrackingApi.updateConnection(company.id, id, { syncEveryHours: hours }));
    if (!ok)
      setIntervals((current) => {
        const values = { ...current.values };
        delete values[id];
        return { ...current, values };
      });
  };

  const run = async (id: string, action: () => Promise<unknown>, message?: string) => {
    setBusy(id);
    try {
      await action();
      if (message) setAlert({ open: true, message, type: 'success' });
      reload();
      return true;
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const statusOf = (connection: Time_Connection) =>
    connection.syncing
      ? { tone: 'Info', text: t('timeTracking.statusSyncing') }
      : connection.status === 'paused'
        ? { tone: '', text: t('timeTracking.statusPaused') }
        : connection.status === 'error'
          ? { tone: 'Bad', text: t('timeTracking.statusError') }
          : { tone: 'Ok', text: t('timeTracking.statusActive') };

  return (
    <>
      <div className="Page_Head">
        <div>
          <h1>{t('timeTracking.connectionsTitle')}</h1>
          <div className="Page_Head_Sub">{t('timeTracking.connectionsSubtitle')}</div>
        </div>
        {showTime && canManage && data && data.length > 0 && (
          <Simple_Button text={t('timeTracking.addConnection')} onClick={() => setAdding(true)} auto />
        )}
      </div>
      {showTime && error && <span className="Time_Tracking_Message Bad">{error}</span>}

      {!showTime ? null : !data ? (
        <span className="Time_Tracking_Message">{t('common.loading')}</span>
      ) : data.length === 0 ? (
        <div className="Card">
          <div className="Empty_State">
            <span className="Time_App_Mark" aria-hidden="true">st</span>
            <span className="Empty_State_Title">{t('timeTracking.noConnectionTitle')}</span>
            <span className="Empty_State_Text">{t('timeTracking.solidtimeCardSubtitle')}</span>
            {canManage && <Simple_Button text={t('timeTracking.addConnection')} onClick={() => setAdding(true)} auto />}
          </div>
        </div>
      ) : (
        data.map((connection) => {
          const status = statusOf(connection);
          const importValue = importOf(connection);
          const importChanged = importValue !== (connection.importFrom ? connection.importFrom.slice(0, 10) : '');
          const facts = [
            { label: t('timeTracking.factClients'), value: String(connection._count.clients) },
            { label: t('timeTracking.factProjects'), value: String(connection._count.projects) },
            { label: t('timeTracking.factPeople'), value: String(connection._count.people) },
            { label: t('timeTracking.factEntries'), value: String(connection._count.entries) },
            {
              label: t('timeTracking.factSynced'),
              value: connection.syncedAt
                ? new Date(connection.syncedAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })
                : t('timeTracking.never'),
            },
          ];
          const open = expanded.has(connection.id);
          const bodyId = `time-app-${connection.id}`;
          return (
            <div key={connection.id} className={`Card Time_App${open ? ' Open' : ''}`}>
              <button
                type="button"
                className="Time_App_Head"
                aria-expanded={open}
                aria-controls={bodyId}
                onClick={() => toggle(connection.id)}
              >
                <span className="Time_App_Mark" aria-hidden="true">st</span>
                <div className="Time_App_Title">
                  <span className="Time_App_Name">
                    solidtime <span className="Time_App_Org">· {connection.organizationName}</span>
                  </span>
                  <span className="Time_Tracking_Sub">
                    {connection.baseUrl.replace(/^https?:\/\//, '')} · {connection.currency.shortCode}
                  </span>
                </div>
                <span className={`Pill ${status.tone}`}>
                  <span className="Dot" />
                  {status.text}
                </span>
                <span className="Time_App_Chevron" aria-hidden="true">
                  <Icon.Chevron_Down />
                </span>
              </button>

              {open && (
              <div id={bodyId}>
              <dl className="Time_App_Facts">
                {facts.map((fact) => (
                  <div key={fact.label} className="Time_App_Fact">
                    <dt>{fact.label}</dt>
                    <dd className="Num">{fact.value}</dd>
                  </div>
                ))}
              </dl>

              {connection.lastError && <span className="Time_App_Error">{connection.lastError}</span>}

              <div className="Time_App_Settings">
                <div className="Time_App_Setting">
                  <div className="Time_App_Setting_Text">
                    <span className="Time_App_Label" id={`${groupId}-syncEvery-${connection.id}`}>
                      {t('timeTracking.syncEvery')}
                    </span>
                    <span className="Time_Tracking_Sub">{t('timeTracking.syncEveryHint')}</span>
                  </div>
                  <div className="Tabs" role="group" aria-labelledby={`${groupId}-syncEvery-${connection.id}`}>
                    {INTERVALS.map((hours) => (
                      <button
                        key={hours}
                        type="button"
                        className={(pendingInterval(connection.id) ?? connection.syncEveryHours) === hours ? 'Active' : ''}
                        aria-pressed={(pendingInterval(connection.id) ?? connection.syncEveryHours) === hours}
                        disabled={!canManage}
                        onClick={() => void chooseInterval(connection.id, hours)}
                      >
                        {t(`timeTracking.every_${hours}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="Time_App_Setting">
                  <div className="Time_App_Setting_Text">
                    <label className="Time_App_Label" htmlFor={`time-import-${connection.id}`}>
                      {t('timeTracking.importFrom')}
                    </label>
                    <span className="Time_Tracking_Sub">
                      {connection.importFrom ? t('timeTracking.importFromHint') : t('timeTracking.importFromAll')}
                    </span>
                  </div>
                  <div className="Time_App_Inline">
                    <Global_Input
                      id={`time-import-${connection.id}`}
                      type="date"
                      value={importValue}
                      disabled={!canManage}
                      onChange={(event) =>
                        setImportDrafts((current) => ({ ...current, [connection.id]: event.target.value }))
                      }
                    />
                    {canManage && importChanged && (
                      <Simple_Button
                        text={t('common.save')}
                        onClick={() => void saveImport(connection)}
                        disabled={busy !== null}
                        small
                        auto
                      />
                    )}
                  </div>
                </div>
              </div>

              {canManage && (
                <div className="Time_App_Foot">
                  <Simple_Button text={t('common.delete')} onClick={() => setDeleting(connection)} variant="Quiet" small auto />
                  <div className="Time_App_Foot_Actions">
                    <Simple_Button
                      text={connection.status === 'paused' ? t('timeTracking.resume') : t('timeTracking.pause')}
                      onClick={() =>
                        void run(connection.id, () =>
                          timeTrackingApi.updateConnection(company.id, connection.id, { paused: connection.status !== 'paused' }),
                        )
                      }
                      disabled={busy !== null}
                      variant="Ghost"
                      small
                      auto
                    />
                    <Simple_Button
                      text={t('timeTracking.syncNow')}
                      onClick={() =>
                        void run(connection.id, () => timeTrackingApi.sync(company.id, connection.id), t('timeTracking.synced'))
                      }
                      disabled={busy !== null || connection.syncing}
                      small
                      auto
                    />
                  </div>
                </div>
              )}
              </div>
              )}
            </div>
          );
        })
      )}

      {showGithub && <Github_Connections companyId={company.id} />}

      {adding && (
        <Time_Connection_Popover
          companyId={company.id}
          onClose={() => setAdding(false)}
          onConnected={() => {
            setAdding(false);
            setAlert({ open: true, message: t('timeTracking.connected'), type: 'success' });
            reload();
          }}
        />
      )}

      {deleting && (
        <Confirm_Popover
          title={t('timeTracking.deleteTitle')}
          subtitle={deleting.organizationName}
          message={t('timeTracking.deleteConfirm')}
          confirmText={t('common.delete')}
          busy={busy === deleting.id}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (await run(deleting.id, () => timeTrackingApi.deleteConnection(company.id, deleting.id))) setDeleting(null);
          }}
        />
      )}
    </>
  );
};

/** As ligações da empresa ao solidtime, um cartão cada: o estado, o que veio, o intervalo, o dia de importação, sincronizar já, pausar e apagar. */
const Time_Tracking_Connections = () => (
  <Time_Tracking_Shell>{(company) => <Connections_Body company={company} />}</Time_Tracking_Shell>
);

export default Time_Tracking_Connections;
