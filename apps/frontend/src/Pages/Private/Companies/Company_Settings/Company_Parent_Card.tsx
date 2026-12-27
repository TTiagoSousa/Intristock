import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import http from '../../../../Service/httpService';
import { End_Points } from '../../../../Service/endPoints';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useAsyncRequest } from '../../../../Hooks/useAsyncRequest';
import type { Company } from '../../../../Hooks/Companies/useCompanies';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';

// O valor do «nenhuma» no dropdown (o backend recebe `null`)
const NONE = 'none';

interface Company_Parent_Card_Props {
  company: Company;
  // Todas as empresas a que a pessoa tem acesso (só as dela servem de mãe)
  companies: Company[];
  onSaved: () => void;
}

/**
 * A empresa-mãe (só o dono a muda): uma das outras empresas dele, ou nenhuma. As filiais,
 * netas… desta não aparecem (fechavam um ciclo; o backend recusa na mesma).
 */
const Company_Parent_Card = ({ company, companies, onSaved }: Company_Parent_Card_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const { loading: saving, run } = useAsyncRequest();
  const saved = company.parentId ?? NONE;
  // A escolha por gravar (null = a que está gravada)
  const [draft, setDraft] = useState<string | null>(null);
  const parentId = draft ?? saved;

  // As que estão debaixo desta, a qualquer nível
  const below = new Set<string>([company.id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const item of companies) {
      if (item.parentId && below.has(item.parentId) && !below.has(item.id)) {
        below.add(item.id);
        grew = true;
      }
    }
  }
  const options = [
    { value: NONE, label: t('companyGroup.noParent') },
    ...companies
      .filter((item) => item.role === 'owner' && !below.has(item.id))
      .map((item) => ({ value: item.id, label: item.name })),
  ];

  const save = async () => {
    const response = await run(() =>
      http.patch(End_Points.Company_Parent_Endpoint(company.id), { parentId: parentId === NONE ? null : parentId }),
    );
    if (!response) return;
    setDraft(null);
    setAlert({ open: true, message: t('companyGroup.parentSaved'), type: 'success' });
    onSaved();
  };

  return (
    <div className="Card Settings_List">
      <div className="Setting_Row">
        <div className="Setting_Text">
          <span className="Setting_Label">{t('companyGroup.parentLabel')}</span>
          <span className="Setting_Hint">{t('companyGroup.parentHint')}</span>
        </div>
        <div className="Setting_Control">
          <Global_Dropdown
            id="company-parent"
            value={parentId}
            onChange={(value) => setDraft(String(value))}
            disabled={saving}
            options={options}
          />
        </div>
      </div>
      <div className="Setting_Row">
        <div className="Setting_Text" />
        <div className="Setting_Control">
          <Simple_Button
            text={t('common.save')}
            onClick={save}
            disabled={saving || parentId === saved}
          />
        </div>
      </div>
    </div>
  );
};

export default Company_Parent_Card;
