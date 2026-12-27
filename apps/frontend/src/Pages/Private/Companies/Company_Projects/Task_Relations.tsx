import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import type { Project_Task_Detail, Relation_Kind } from '../../../../Hooks/Projects/projectTypes';

// As escolhas do lado desta tarefa: o tipo e o sentido
const CHOICES: { value: string; kind: Relation_Kind; direction: 'from' | 'to' }[] = [
  { value: 'from.blocks', kind: 'blocks', direction: 'from' },
  { value: 'to.blocks', kind: 'blocks', direction: 'to' },
  { value: 'from.relates', kind: 'relates', direction: 'from' },
  { value: 'from.duplicates', kind: 'duplicates', direction: 'from' },
  { value: 'to.duplicates', kind: 'duplicates', direction: 'to' },
];

interface Task_Relations_Props {
  task: Project_Task_Detail;
  canEdit: boolean;
  onOpen: (taskId: string, projectId: string) => void;
  onAdd: (input: { kind: Relation_Kind; direction: 'from' | 'to'; key: string }) => Promise<unknown>;
  onRemove: (relationId: string) => Promise<unknown>;
}

/** As relações ("Bloqueia", "Bloqueada por", "Relacionada com", "Duplica"…), juntar pela chave e tirar. */
const Task_Relations = ({ task, canEdit, onOpen, onAdd, onRemove }: Task_Relations_Props) => {
  const { t } = useTranslation();
  const [choice, setChoice] = useState(CHOICES[0].value);
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);

  const add = async () => {
    const picked = CHOICES.find((item) => item.value === choice)!;
    if (!key.trim() || saving) return;
    setSaving(true);
    try {
      await onAdd({ kind: picked.kind, direction: picked.direction, key: key.trim() });
      setKey('');
    } catch {
      // O aviso já foi mostrado por quem chama
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="Task_Relations">
      {task.relations.length === 0 && <p className="Muted">{t('projects.relations.empty')}</p>}
      {task.relations.map((relation) => (
        <div key={relation.id} className="Task_Link_Row">
          <span className="Task_Relation_Kind">
            {t(`projects.relations.${relation.kind === 'relates' ? 'from' : relation.direction}.${relation.kind}`)}
          </span>
          <button
            type="button"
            className="Task_Related"
            onClick={() => onOpen(relation.task.id, relation.task.projectId)}
          >
            <span className="Task_Key">{relation.task.key}</span>
            <span>{relation.task.title}</span>
          </button>
          <span className={`State_Dot State_${relation.task.state.color}`} title={relation.task.state.name} />
          {canEdit && (
            <button
              type="button"
              className="Icon_Button Tiny"
              aria-label={t('projects.relations.remove')}
              title={t('projects.relations.remove')}
              onClick={() => void onRemove(relation.id).catch(() => {})}
            >
              ×
            </button>
          )}
        </div>
      ))}
      {canEdit && (
        <div className="Task_Link_New">
          <Global_Dropdown
            value={choice}
            onChange={(value) => setChoice(String(value))}
            options={CHOICES.map((item) => ({ value: item.value, label: t(`projects.relations.${item.value}`) }))}
          />
          <Global_Input
            value={key}
            placeholder={t('projects.relations.keyPlaceholder')}
            ariaLabel={t('projects.relations.keyPlaceholder')}
            onChange={(event) => setKey(event.target.value)}
          />
          <Simple_Button text={t('projects.relations.add')} small auto disabled={!key.trim() || saving} onClick={add} />
        </div>
      )}
    </div>
  );
};

export default Task_Relations;
