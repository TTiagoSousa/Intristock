import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';

interface Portfolio_Edit_Popover_Props {
  name: string;
  onClose: () => void;
  // Grava; devolve a mensagem de erro, ou null se correu bem
  onSave: (name: string) => Promise<string | null>;
}

/** Editar um portefólio manual: por agora, o nome (único na pessoa). */
const Portfolio_Edit_Popover = ({ name: current, onClose, onSave }: Portfolio_Edit_Popover_Props) => {
  const { t } = useTranslation();
  const [name, setName] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  return (
    <Popover_Shell
      onClose={onClose}
      as="form"
      className="Narrow"
      dirty={trimmed !== current}
      confirmDiscard
      onSubmit={async (e) => {
        e.preventDefault();
        if (!trimmed || saving) return;
        if (trimmed === current) return onClose();
        setSaving(true);
        const failed = await onSave(trimmed);
        setSaving(false);
        if (failed) setError(failed);
        else onClose();
      }}
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('portfolio.editTitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>
      <div className="Popover_Body Single_Column">
        <div className="Form_Field">
          <label htmlFor="portfolio-name">{t('portfolio.name')} *</label>
          <Global_Input id="portfolio-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </div>
        {error && <span className="Field_Hint Earnings_Error">{error}</span>}
      </div>
      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('common.save')} disabled={saving || !trimmed} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Portfolio_Edit_Popover;
