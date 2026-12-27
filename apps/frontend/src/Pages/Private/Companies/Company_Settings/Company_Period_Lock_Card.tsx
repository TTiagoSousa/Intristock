import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import http from '../../../../Service/httpService';
import { End_Points } from '../../../../Service/endPoints';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useAsyncRequest } from '../../../../Hooks/useAsyncRequest';
import type { Company } from '../../../../Hooks/Companies/useCompanies';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';

interface Company_Period_Lock_Card_Props {
  company: Company;
  // `settings.edit`: fecha e reabre; sem ela só se vê até quando está fechado
  canEdit: boolean;
  onSaved: () => void;
}

/**
 * O fecho de períodos (`Company.lockedUntil`): até ao dia escolhido (inclusive) nada se cria, muda
 * ou apaga nos pagamentos, no stock, nos ativos e no banco de horas. Reabrir tira o fecho todo.
 */
const Company_Period_Lock_Card = ({ company, canEdit, onSaved }: Company_Period_Lock_Card_Props) => {
  const { t, i18n } = useTranslation();
  const { setAlert } = useAlert();
  const { loading: saving, run } = useAsyncRequest();
  const saved = company.lockedUntil ? company.lockedUntil.slice(0, 10) : '';
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? saved;
  const locale = localeOf(i18n.language);

  const save = async (lockedUntil: string | null) => {
    const response = await run(() => http.patch(End_Points.Company_Lock_Endpoint(company.id), { lockedUntil }));
    if (!response) return;
    setDraft(null);
    setAlert({
      open: true,
      message: lockedUntil
        ? t('periodLock.saved', { date: formatDateOnly(lockedUntil, locale) })
        : t('periodLock.reopened'),
      type: 'success',
    });
    onSaved();
  };

  return (
    <div className="Card Settings_List">
      <div className="Setting_Row">
        <div className="Setting_Text">
          <span className="Setting_Label">{t('periodLock.label')}</span>
          <span className="Setting_Hint">
            {saved ? t('periodLock.closedUntil', { date: formatDateOnly(saved, locale) }) : t('periodLock.open')}
            {' · '}
            {canEdit ? t('periodLock.description') : t('periodLock.readOnly')}
          </span>
        </div>
        <div className="Setting_Control">
          <Global_Input
            id="company-locked-until"
            type="date"
            value={value}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!canEdit || saving}
          />
        </div>
      </div>
      {canEdit && (
        <div className="Setting_Row">
          <div className="Setting_Text" />
          <div className="Setting_Control">
            {saved && (
              <Simple_Button
                text={t('periodLock.reopen')}
                onClick={() => save(null)}
                disabled={saving}
                variant="Ghost"
              />
            )}
            <Simple_Button
              text={t('periodLock.save')}
              onClick={() => save(value || null)}
              disabled={saving || !value || value === saved}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Company_Period_Lock_Card;
