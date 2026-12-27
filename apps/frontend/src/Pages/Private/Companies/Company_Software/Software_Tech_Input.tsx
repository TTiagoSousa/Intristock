import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';

const MAX_TECH = 30;

interface Software_Tech_Input_Props {
  id: string;
  value: string[];
  onChange: (value: string[]) => void;
}

/**
 * As tecnologias em pastilhas: escreve-se uma e o Enter (ou a vírgula) junta-a; o × tira-a. As
 * repetidas (sem contar maiúsculas) não entram.
 */
const Software_Tech_Input = ({ id, value, onChange }: Software_Tech_Input_Props) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');

  const add = (raw: string) => {
    const items = raw
      .split(',')
      .map((item) => item.trim().replace(/\s+/g, ' ').slice(0, 40))
      .filter(Boolean);
    const next = [...value];
    for (const item of items)
      if (next.length < MAX_TECH && !next.some((existing) => existing.toLowerCase() === item.toLowerCase()))
        next.push(item);
    if (next.length !== value.length) onChange(next);
  };

  return (
    <div className="Software_Tech">
      {value.length > 0 && (
        <div className="Software_Tags">
          {value.map((item) => (
            <span key={item} className="Software_Chip">
              {item}
              <button
                type="button"
                className="Software_Chip_Remove"
                aria-label={t('software.techRemove', { name: item })}
                onClick={() => onChange(value.filter((existing) => existing !== item))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {/* O Enter junta a tecnologia em vez de gravar o formulário */}
      <div
        className="Software_Inline_Add"
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          add(draft);
          setDraft('');
        }}
      >
        <Global_Input
          id={id}
          value={draft}
          maxLength={200}
          placeholder={t('software.techPlaceholder')}
          disabled={value.length >= MAX_TECH}
          onChange={(event) => {
            const text = event.target.value;
            if (text.includes(',')) {
              add(text);
              setDraft('');
            } else setDraft(text);
          }}
          onBlur={() => {
            if (draft.trim()) {
              add(draft);
              setDraft('');
            }
          }}
        />
      </div>
    </div>
  );
};

export default Software_Tech_Input;
