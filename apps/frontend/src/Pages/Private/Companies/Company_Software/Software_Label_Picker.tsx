import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  SOFTWARE_COLOR_COUNT,
  notifySoftwareChanged,
  softwareApi,
  type Software_Label,
} from '../../../../Hooks/Companies/useSoftware';

interface Software_Label_Picker_Props {
  companyId: string;
  labels: Software_Label[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

/**
 * As etiquetas de um software: as da empresa em pastilhas (clicar escolhe ou tira) e, por baixo,
 * uma nova pelo nome (fica logo escolhida). Mudar o nome, a cor ou apagar é nas «Etiquetas» do
 * painel do software.
 */
const Software_Label_Picker = ({ companyId, labels, selected, onChange }: Software_Label_Picker_Props) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // As criadas aqui aparecem já, antes de a lista da empresa voltar
  const [created, setCreated] = useState<Software_Label[]>([]);
  const all = [...labels, ...created.filter((label) => !labels.some((existing) => existing.id === label.id))];

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]);

  const create = async () => {
    const name = draft.trim();
    if (!name || creating) return;
    const existing = all.find((label) => label.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!selected.includes(existing.id)) onChange([...selected, existing.id]);
      setDraft('');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const label = await softwareApi.createLabel(companyId, { name, color: all.length % SOFTWARE_COLOR_COUNT });
      setCreated((previous) => [...previous, label]);
      onChange([...selected, label.id]);
      setDraft('');
      notifySoftwareChanged();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="Software_Label_Picker">
      {all.length === 0 ? (
        <span className="Field_Hint">{t('software.labelsEmpty')}</span>
      ) : (
        <div className="Software_Tags">
          {all.map((label) => {
            const active = selected.includes(label.id);
            return (
              <button
                key={label.id}
                type="button"
                aria-pressed={active}
                className={`Software_Label Software_Label_Toggle Software_Tone_${label.color}${active ? ' Selected' : ''}`}
                onClick={() => toggle(label.id)}
              >
                {active && <span aria-hidden="true">✓</span>}
                {label.name}
              </button>
            );
          })}
        </div>
      )}
      {/* O Enter cria a etiqueta em vez de gravar o formulário */}
      <div
        className="Software_Inline_Add"
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          void create();
        }}
      >
        <Global_Input
          value={draft}
          maxLength={40}
          ariaLabel={t('software.labelNew')}
          placeholder={t('software.labelNewPlaceholder')}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Simple_Button
          text={t('software.labelAdd')}
          variant="Ghost"
          small
          auto
          disabled={!draft.trim() || creating}
          onClick={() => void create()}
        />
      </div>
      {error && <span className="Field_Hint Software_Error">{error}</span>}
    </div>
  );
};

export default Software_Label_Picker;
