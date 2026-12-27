import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import type { Project_Task_Detail } from '../../../../Hooks/Projects/projectTypes';

interface Task_Links_Props {
  task: Project_Task_Detail;
  canEdit: boolean;
  onAdd: (link: { title?: string; url: string }) => Promise<unknown>;
  onRemove: (linkId: string) => Promise<unknown>;
}

/** Os links de uma tarefa (abrem num separador novo), juntar e tirar. */
const Task_Links = ({ task, canEdit, onAdd, onRemove }: Task_Links_Props) => {
  const { t } = useTranslation();
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const add = async () => {
    if (!url.trim() || saving) return;
    setSaving(true);
    try {
      await onAdd({ url: url.trim(), title: title.trim() || undefined });
      setUrl('');
      setTitle('');
    } catch {
      // O aviso já foi mostrado por quem chama
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="Task_Links">
      {task.links.length === 0 && <p className="Muted">{t('projects.links.empty')}</p>}
      {task.links.map((link) => (
        <div key={link.id} className="Task_Link_Row">
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            {link.title}
          </a>
          <span className="Muted Task_Link_Url">{link.url}</span>
          {canEdit && (
            <button
              type="button"
              className="Icon_Button Tiny"
              aria-label={t('projects.links.remove')}
              title={t('projects.links.remove')}
              onClick={() => void onRemove(link.id).catch(() => {})}
            >
              ×
            </button>
          )}
        </div>
      ))}
      {canEdit && (
        <div className="Task_Link_New">
          <Global_Input
            value={url}
            placeholder="https://"
            ariaLabel={t('projects.links.url')}
            onChange={(event) => setUrl(event.target.value)}
          />
          <Global_Input
            value={title}
            placeholder={t('projects.links.title')}
            ariaLabel={t('projects.links.title')}
            onChange={(event) => setTitle(event.target.value)}
          />
          <Simple_Button text={t('projects.links.add')} small auto disabled={!url.trim() || saving} onClick={add} />
        </div>
      )}
    </div>
  );
};

export default Task_Links;
