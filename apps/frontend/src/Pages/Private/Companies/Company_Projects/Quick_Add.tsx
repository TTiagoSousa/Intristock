import { useState } from 'react';
import { useTranslation } from 'react-i18next';

interface Quick_Add_Props {
  onAdd: (title: string) => Promise<unknown>;
  onDone: () => void;
}

/** O campo de criar já numa coluna (ou num grupo da lista): Enter cria e fica para a seguinte, Esc fecha. */
const Quick_Add = ({ onAdd, onDone }: Quick_Add_Props) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const value = title.trim();
    if (!value || saving) return;
    setSaving(true);
    await onAdd(value);
    setSaving(false);
    setTitle('');
  };

  return (
    <input
      className="Task_Quick_Add"
      autoFocus
      value={title}
      disabled={saving}
      placeholder={t('projects.board.quickPlaceholder')}
      aria-label={t('projects.board.quickPlaceholder')}
      onChange={(event) => setTitle(event.target.value)}
      onBlur={() => !title.trim() && onDone()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          void submit();
        } else if (event.key === 'Escape') {
          event.stopPropagation();
          onDone();
        }
      }}
    />
  );
};

export default Quick_Add;
