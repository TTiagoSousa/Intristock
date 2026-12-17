import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';

interface Time_Paid_At_Popover_Props {
  // Quem pagou e a quem (no subtítulo)
  subtitle: string;
  paidAt: string;
  onSave: (paidAt: string) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}

/**
 * Mudar o dia de um recebimento de um cliente ou de um pagamento a uma pessoa: o pagamento nos
 * Pagamentos da empresa (e o ganho, num pagamento a quem muda) acompanha; as horas pagas não mudam.
 */
const Time_Paid_At_Popover = ({ subtitle, paidAt, onSave, onClose, onDone }: Time_Paid_At_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [day, setDay] = useState(paidAt);
  const [saving, setSaving] = useState(false);
  const invalid = !/^\d{4}-\d{2}-\d{2}$/.test(day) || day === paidAt;

  const submit = async () => {
    if (invalid || saving) return;
    setSaving(true);
    try {
      await onSave(day);
      setAlert({ open: true, type: 'success', message: t('timeTracking.paidAtSaved') });
      onDone();
    } catch (reason) {
      setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover_Shell onClose={onClose} className="Narrow" dirty={day !== paidAt}>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('timeTracking.paidAtTitle')}</span>
          <span className="Popover_Subtitle">{subtitle}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        <div className="Form_Field">
          <label htmlFor="time-paid-at">{t('timeTracking.settlePaidAt')}</label>
          <Global_Input id="time-paid-at" type="date" value={day} onChange={(event) => setDay(event.target.value)} />
          <span className="Field_Hint">{t('timeTracking.paidAtHint')}</span>
        </div>
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button text={t('common.save')} onClick={submit} disabled={invalid || saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Time_Paid_At_Popover;
