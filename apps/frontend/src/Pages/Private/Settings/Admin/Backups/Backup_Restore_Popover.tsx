import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../../Components/Inputs/Global_Input/Global_Input';
import Popover_Shell from '../../../../../Components/Popover_Shell/Popover_Shell';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import type { Backup_Entry } from '../../../../../Hooks/System/useBackups';
import { formatBytes } from './formatBytes';

interface Backup_Restore_Popover_Props {
  // Um backup da lista; sem ele, escolhe-se um ficheiro do computador
  backup: Backup_Entry | null;
  formatDate: (iso: string | null) => string;
  onUpload: (file: File, onProgress: (fraction: number) => void) => Promise<string>;
  onRestore: (source: { name?: string; upload?: string }, passphrase: string) => Promise<void>;
  onClose: () => void;
}

/**
 * Repor um backup: o ficheiro (da lista ou carregado), a frase e a confirmação de que a
 * instalação toda volta a ser a do backup. Carregar um ficheiro grande mostra o progresso.
 */
const Backup_Restore_Popover = ({ backup, formatDate, onUpload, onRestore, onClose }: Backup_Restore_Popover_Props) => {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const hasSource = Boolean(backup || file);
  const valid = hasSource && passphrase.length > 0 && understood;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    setError('');
    try {
      if (backup) {
        await onRestore({ name: backup.name }, passphrase);
      } else if (file) {
        setProgress(0);
        const upload = await onUpload(file, setProgress);
        await onRestore({ upload }, passphrase);
      }
      onClose();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setProgress(null);
      setSaving(false);
    }
  };

  return (
    <Popover_Shell
      onClose={onClose}
      as="form"
      className="Narrow"
      onSubmit={submit}
      dirty={passphrase.length > 0 || Boolean(file)}
      closeOnBackdrop={!saving}
      closeOnEscape={!saving}
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('backups.restoreTitle')}</span>
          <span className="Popover_Subtitle">
            {backup ? formatDate(backup.createdAt) : t('backups.restoreFromFile')}
          </span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} disabled={saving} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body">
        {backup ? (
          <dl className="Backups_Facts">
            <div>
              <dt>{t('backups.version')}</dt>
              <dd className="Num">{backup.version ?? '—'}</dd>
            </div>
            <div>
              <dt>{t('backups.size')}</dt>
              <dd className="Num">{formatBytes(backup.size)}</dd>
            </div>
            <div>
              <dt>{t('backups.by')}</dt>
              <dd>{backup.by ?? '—'}</dd>
            </div>
          </dl>
        ) : (
          <div className="Form_Field">
            <label htmlFor="backup-file">{t('backups.file')} *</label>
            <div className="Backups_File">
              <Simple_Button
                text={file ? t('backups.fileChange') : t('backups.filePick')}
                onClick={() => inputRef.current?.click()}
                disabled={saving}
                variant="Ghost"
                small
                auto
              />
              <span className="Backups_File_Name">
                {file ? `${file.name} · ${formatBytes(file.size)}` : t('backups.fileHint')}
              </span>
              <input
                ref={inputRef}
                id="backup-file"
                type="file"
                accept=".gpg"
                className="Backups_File_Input"
                onChange={(event) => {
                  const picked = event.target.files?.[0];
                  event.target.value = '';
                  if (picked) setFile(picked);
                }}
              />
            </div>
          </div>
        )}

        <div className="Form_Field">
          <label htmlFor="backup-restore-passphrase">{t('backups.passphrase')} *</label>
          <Global_Input
            id="backup-restore-passphrase"
            type="password"
            value={passphrase}
            autoComplete="off"
            disabled={saving}
            onChange={(event) => setPassphrase(event.target.value)}
          />
          <span className="Field_Hint">{t('backups.restorePassphraseHint')}</span>
        </div>

        <div className="Backups_Danger">
          <p>{t('backups.restoreWarning')}</p>
          <label className="Backups_Check">
            <input
              type="checkbox"
              checked={understood}
              disabled={saving}
              onChange={(event) => setUnderstood(event.target.checked)}
            />
            <span>{t('backups.restoreUnderstood')}</span>
          </label>
        </div>

        {progress !== null && (
          <div className="Backups_Progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <span className="Backups_Progress_Label">
              {progress < 1 ? t('backups.uploading', { percent: Math.round(progress * 100) }) : t('backups.uploaded')}
            </span>
            <span className="Backups_Progress_Track">
              <span className="Backups_Progress_Bar" style={{ transform: `scaleX(${progress})` }} />
            </span>
          </div>
        )}

        {error && <p className="Backups_Error">{error}</p>}
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" disabled={saving} />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('backups.restore')} variant="Danger" disabled={!valid || saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Backup_Restore_Popover;
