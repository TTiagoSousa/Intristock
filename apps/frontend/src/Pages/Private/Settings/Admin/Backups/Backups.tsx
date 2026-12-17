import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../../Components/Confirm_Popover/Confirm_Popover';
import { useBackups, type Backup_Entry, type Backup_Task } from '../../../../../Hooks/System/useBackups';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import { localeOf } from '../../../../../utils/locale';
import Backup_Create_Popover from './Backup_Create_Popover';
import Backup_Restore_Popover from './Backup_Restore_Popover';
import { formatBytes } from './formatBytes';
import '../Admin.scss';
import './Backups.scss';

// Os passos que o deploy/proxmox/backup-task.sh escreve (os outros mostram a mensagem dele)
const STEPS = [
  'start',
  'space',
  'database',
  'config',
  'documents',
  'encrypt',
  'verify',
  'decrypt',
  'check',
  'safety',
  'stop',
  'migrate',
  'candles',
  'delete',
] as const;

const Backups = () => {
  const { t, i18n } = useTranslation();
  const { overview, task, restarting, error, busy, create, upload, restore, remove, downloadUrl } = useBackups();
  const [creating, setCreating] = useState(false);
  // null = fechado; 'file' = de um ficheiro do computador; senão, um da lista
  const [restoring, setRestoring] = useState<Backup_Entry | 'file' | null>(null);
  const [deleting, setDeleting] = useState<Backup_Entry | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);

  const formatDate = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleString(localeOf(i18n.language), { dateStyle: 'medium', timeStyle: 'short' })
      : '—';

  const enabled = overview?.enabled ?? false;
  const backups = overview?.backups ?? [];

  const headline = (current: Backup_Task) => {
    const action = current.action ?? 'create';
    if (current.state === 'queued') return t('backups.task.queued');
    if (current.state === 'running') {
      if (restarting && action === 'restore') return t('backups.task.restarting');
      const step = STEPS.find((key) => key === current.step);
      return step ? t(`backups.steps.${step}`) : (current.message ?? t('backups.task.running'));
    }
    if (current.state === 'success') return t(`backups.task.done_${action}`);
    return t(`backups.task.failed_${action}`);
  };

  return (
    <div className="Admin_Page Backups">
      <div className="Page_Head">
        <div>
          <h1>{t('backups.title')}</h1>
          <div className="Page_Head_Sub">{t('backups.subtitle')}</div>
        </div>
        {enabled && (
          <div className="Page_Head_Actions">
            <Simple_Button text={t('backups.restoreFromFile')} onClick={() => setRestoring('file')} disabled={busy} variant="Ghost" auto />
            <Simple_Button text={t('backups.create')} onClick={() => setCreating(true)} disabled={busy} auto />
          </div>
        )}
      </div>

      {error && <p className="Backups_Error">{error}</p>}

      {overview && !enabled && (
        <div className="Card Admin_Block">
          <p className="Admin_Message">{t('backups.vmOnly')}</p>
        </div>
      )}

      {task && task.state !== 'idle' && (
        <div className={`Card Admin_Block Backups_Task ${task.state}`} aria-live="polite">
          <div className="Admin_Block_Body">
            <div className="Backups_Task_Head">
              <span className={`Backups_Dot ${task.state}`} aria-hidden="true" />
              <span className="Backups_Task_Title">{headline(task)}</span>
              <span className="Backups_Task_When">
                {task.finishedAt ? formatDate(task.finishedAt) : formatDate(task.startedAt)}
                {task.by ? ` · ${task.by}` : ''}
              </span>
            </div>
            {(task.state === 'success' || task.state === 'failed') && task.message && (
              <p className="Backups_Task_Message">{task.message}</p>
            )}
            {task.action === 'restore' && task.state === 'running' && (
              <p className="Backups_Task_Message">{t('backups.task.restoreNote')}</p>
            )}
            {task.log.length > 0 && (
              <div className="Backups_Log">
                <button type="button" onClick={() => setShowLog((value) => !value)} aria-expanded={showLog}>
                  {showLog ? t('backups.hideLog') : t('backups.showLog')}
                </button>
                {showLog && <pre>{task.log.join('\n')}</pre>}
              </div>
            )}
          </div>
        </div>
      )}

      {enabled && (
        <div className="Card Admin_Block Full">
          <div className="Card_Header">
            <div className="Card_Header_Text">
              <span className="Card_Title">{t('backups.listTitle')}</span>
              <span className="Card_Subtitle">{t('backups.listHint')}</span>
            </div>
          </div>
          {backups.length === 0 ? (
            <div className="Admin_Block_Body">
              <div className="Empty_State">
                <span className="Empty_State_Title">{t('backups.empty')}</span>
                <span className="Empty_State_Text">{t('backups.emptyHint')}</span>
              </div>
            </div>
          ) : (
            <div className="Admin_Block_Body">
              <div className="Table_Wrap">
                <table className="Table">
                  <thead>
                    <tr>
                      <th>{t('backups.date')}</th>
                      <th>{t('backups.version')}</th>
                      <th>{t('backups.contents')}</th>
                      <th className="Right">{t('backups.size')}</th>
                      <th>{t('backups.by')}</th>
                      <th className="Right">
                        <span className="Backups_Hidden">{t('backups.actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {backups.map((backup) => (
                      <tr key={backup.name}>
                        <td className="Admin_Nowrap">
                          {formatDate(backup.createdAt)}
                          {backup.foreign && <div className="Admin_Muted_Cell">{t('backups.foreign')}</div>}
                        </td>
                        <td className="Num">{backup.version ?? '—'}</td>
                        <td className="Admin_Muted_Cell">
                          {backup.garage ? t('backups.contentsAll') : t('backups.contentsNoDocuments')}
                        </td>
                        <td className="Num Right Admin_Nowrap">{formatBytes(backup.size)}</td>
                        <td>{backup.by ?? '—'}</td>
                        <td className="Right">
                          <div className="Backups_Row_Actions">
                            <a className="Backups_Link" href={downloadUrl(backup.name)} download={backup.name}>
                              {t('backups.download')}
                            </a>
                            <Simple_Button
                              text={t('backups.restore')}
                              onClick={() => setRestoring(backup)}
                              disabled={busy}
                              variant="Ghost"
                              small
                              auto
                            />
                            <Simple_Button
                              text={t('common.delete')}
                              onClick={() => {
                                setDeleteError(null);
                                setDeleting(backup);
                              }}
                              disabled={busy}
                              variant="Quiet"
                              small
                              auto
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <p className="Backups_Footnote">{t('backups.dailyNote')}</p>
        </div>
      )}

      {creating && <Backup_Create_Popover onCreate={create} onClose={() => setCreating(false)} />}

      {restoring && (
        <Backup_Restore_Popover
          backup={restoring === 'file' ? null : restoring}
          formatDate={formatDate}
          onUpload={upload}
          onRestore={restore}
          onClose={() => setRestoring(null)}
        />
      )}

      {deleting && (
        <Confirm_Popover
          title={t('backups.deleteTitle')}
          subtitle={formatDate(deleting.createdAt)}
          message={t('backups.deleteMessage')}
          confirmText={t('common.delete')}
          error={deleteError}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await remove(deleting.name);
              setDeleting(null);
            } catch (requestError) {
              setDeleteError(getErrorMessage(requestError));
            }
          }}
        />
      )}
    </div>
  );
};

export default Backups;
