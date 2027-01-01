import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

/** Uma lista de textos: escreve e Enter (ou vírgula) junta; o × tira. */
const Chips_Input = ({
  id,
  values,
  onChange,
  placeholder,
}: {
  id: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const add = () => {
    const value = draft.trim();
    if (value && !values.includes(value) && values.length < 50) onChange([...values, value.slice(0, 200)]);
    setDraft('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add();
    } else if (event.key === 'Backspace' && !draft && values.length) onChange(values.slice(0, -1));
  };
  return (
    <div className="Chips_Input">
      {values.map((value) => (
        <span key={value} className="Chips_Input_Chip">
          {value}
          <button
            type="button"
            aria-label={t('connectedApps.rules.removeValue', { value })}
            onClick={() => onChange(values.filter((item) => item !== value))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        placeholder={values.length ? '' : placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={add}
        maxLength={200}
      />
    </div>
  );
};

export default Chips_Input;
