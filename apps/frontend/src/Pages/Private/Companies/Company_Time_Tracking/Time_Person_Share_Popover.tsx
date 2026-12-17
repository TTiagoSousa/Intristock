import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { timeTrackingApi, type Time_Client, type Time_Person } from '../../../../Hooks/Companies/useTimeTracking';

interface Time_Person_Share_Popover_Props {
  companyId: string;
  person: Time_Person;
  // Os clientes da ligação da pessoa
  clients: Time_Client[];
  onClose: () => void;
  onSaved: () => void;
}

const parsePct = (text: string) => {
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  const value = Number(clean);
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : Number.NaN;
};

/** A parte do valor das horas de cada cliente que se paga a uma pessoa (vazio = a % geral dela). */
const Time_Person_Share_Popover = ({ companyId, person, clients, onClose, onSaved }: Time_Person_Share_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(person.clientShares.map((share) => [share.clientId, String(share.payPct)])),
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const parsed = clients.map((client) => ({ client, value: parsePct(values[client.id] ?? '') }));
  const invalid = parsed.some((row) => Number.isNaN(row.value));
  const fallback =
    person.payRate !== null
      ? t('timeTracking.shareFallbackRate', { rate: person.payRate })
      : t('timeTracking.shareFallbackPct', { pct: person.payPct ?? 100 });

  const submit = async () => {
    if (invalid || saving) return;
    setSaving(true);
    try {
      await timeTrackingApi.updatePerson(companyId, person.id, {
        clientShares: parsed
          .filter((row) => row.value !== null)
          .map((row) => ({ clientId: row.client.id, payPct: row.value as number })),
      });
      setAlert({ open: true, message: t('timeTracking.paySaved'), type: 'success' });
      onSaved();
      onClose();
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover_Shell onClose={onClose} className="Narrow" dirty={dirty} confirmDiscard>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('timeTracking.shareTitle', { name: person.name })}</span>
          <span className="Popover_Subtitle">{t('timeTracking.shareSubtitle', { fallback })}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        {clients.length === 0 ? (
          <span className="Field_Hint">{t('timeTracking.shareNoClients')}</span>
        ) : (
          clients.map((client) => (
            <div className="Form_Field" key={client.id}>
              <label htmlFor={`share-${client.id}`}>{client.name}</label>
              <Global_Input
                id={`share-${client.id}`}
                value={values[client.id] ?? ''}
                placeholder={fallback}
                onChange={(event) => {
                  setDirty(true);
                  setValues((current) => ({ ...current, [client.id]: event.target.value }));
                }}
              />
            </div>
          ))
        )}
        {invalid && <span className="Field_Hint">{t('timeTracking.sharePctInvalid')}</span>}
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button text={t('common.save')} onClick={() => void submit()} disabled={invalid || saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Time_Person_Share_Popover;
