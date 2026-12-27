import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../Contexts/Alert_Context';
import type { AssetUsagePayload, AssetUsageRow } from '../../../../Hooks/Companies/useCompanyAssetDetail';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { localToday } from '../../../../utils/dates';

interface Asset_Usage_Popover_Props {
  assetName: string;
  // A corrigir; sem ela, um registo novo
  row?: AssetUsageRow;
  onClose: () => void;
  onSubmit: (payload: AssetUsagePayload) => Promise<void>;
}

// Registar (ou corrigir) horas de uso de uma máquina à mão
const Asset_Usage_Popover = ({ assetName, row, onClose, onSubmit }: Asset_Usage_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [date, setDate] = useState(row ? row.date.slice(0, 10) : localToday());
  const [hours, setHours] = useState(row ? String(Number(row.hours)) : '');
  const [note, setNote] = useState(row?.note ?? '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!(Number(hours) > 0)) {
      setAlert({ open: true, message: t('production.usage.hoursInvalid'), type: 'error' });
      return;
    }
    setSaving(true);
    await onSubmit({ date, hours: Number(hours), note: note.trim() || null });
    setSaving(false);
  };

  return (
    <Popover_Shell onClose={onClose} as="form" onSubmit={handleSubmit} className="Narrow">
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">
            {t(row ? 'production.usage.editTitle' : 'production.usage.addTitle')}
          </span>
          <span className="Popover_Subtitle">{assetName}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        <div className="Form_Field">
          <label htmlFor="usage-date">{t('production.usage.columnDate')} *</label>
          <Global_Input id="usage-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <div className="Form_Field">
          <label htmlFor="usage-hours">{t('production.usage.columnHours')} *</label>
          <Global_Input
            id="usage-hours"
            type="number"
            value={hours}
            onChange={(event) => setHours(event.target.value)}
            placeholder="0"
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="usage-note">{t('production.usage.columnNote')}</label>
          <textarea
            id="usage-note"
            className="Form_Textarea"
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('production.usage.notePlaceholder')}
          />
        </div>
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('common.save')} disabled={saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Asset_Usage_Popover;
