import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../../Components/Inputs/Global_Input/Global_Input';
import Popover_Shell from '../../../../../Components/Popover_Shell/Popover_Shell';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';

const MIN_LENGTH = 12;

interface Backup_Create_Popover_Props {
  onCreate: (passphrase: string) => Promise<void>;
  onClose: () => void;
}

/** A frase com que o backup se cifra, duas vezes: sem ela o ficheiro não abre, nem aqui. */
const Backup_Create_Popover = ({ onCreate, onClose }: Backup_Create_Popover_Props) => {
  const { t } = useTranslation();
  const [passphrase, setPassphrase] = useState('');
  const [repeat, setRepeat] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const tooShort = passphrase.length > 0 && passphrase.length < MIN_LENGTH;
  const mismatch = repeat.length > 0 && repeat !== passphrase;
  const valid = passphrase.length >= MIN_LENGTH && repeat === passphrase;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    setError('');
    try {
      await onCreate(passphrase);
      onClose();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setSaving(false);
    }
  };

  return (
    <Popover_Shell onClose={onClose} as="form" className="Narrow" onSubmit={submit} dirty={passphrase.length > 0}>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('backups.createTitle')}</span>
          <span className="Popover_Subtitle">{t('backups.createSubtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body">
        <div className="Form_Field">
          <label htmlFor="backup-passphrase">{t('backups.passphrase')} *</label>
          <Global_Input
            id="backup-passphrase"
            type="password"
            value={passphrase}
            autoComplete="new-password"
            onChange={(event) => setPassphrase(event.target.value)}
          />
          <span className={`Field_Hint${tooShort ? ' Field_Hint_Error' : ''}`}>
            {t('backups.passphraseHint', { count: MIN_LENGTH })}
          </span>
        </div>

        <div className="Form_Field">
          <label htmlFor="backup-passphrase-repeat">{t('backups.passphraseRepeat')} *</label>
          <Global_Input
            id="backup-passphrase-repeat"
            type="password"
            value={repeat}
            autoComplete="new-password"
            onChange={(event) => setRepeat(event.target.value)}
          />
          {mismatch && <span className="Field_Hint Field_Hint_Error">{t('backups.passphraseMismatch')}</span>}
        </div>

        <p className="Backups_Warning">{t('backups.passphraseKeep')}</p>
        {error && <p className="Backups_Error">{error}</p>}
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('backups.create')} disabled={!valid || saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Backup_Create_Popover;
