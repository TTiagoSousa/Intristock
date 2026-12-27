import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  TASK_PRIORITIES,
  type Project_Detail,
  type Task_Input,
  type Task_Priority,
} from '../../../../Hooks/Projects/projectTypes';

interface Task_Create_Popover_Props {
  project: Project_Detail;
  // A coluna onde entra (null = a de entrada do projeto)
  stateId: string | null;
  onClose: () => void;
  onCreate: (input: Task_Input & { title: string }) => Promise<unknown>;
}

/** Uma tarefa nova: o título, a descrição, a coluna, a prioridade e o responsável. */
const Task_Create_Popover = ({ project, stateId, onClose, onCreate }: Task_Create_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [state, setState] = useState(stateId ?? project.settings.defaultStateId ?? project.states[0]?.id ?? '');
  const [priority, setPriority] = useState<Task_Priority>('none');
  const [assigneeId, setAssigneeId] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onCreate({
        title: title.trim(),
        description,
        stateId: state || undefined,
        priority,
        assigneeId: assigneeId || null,
      });
    } catch (reason) {
      setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
      setSaving(false);
    }
  };

  return (
    <Popover_Shell
      onClose={onClose}
      as="form"
      confirmDiscard
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('projects.task.new')}</span>
          <span className="Popover_Subtitle">{project.name}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        <div className="Form_Field">
          <label htmlFor="task-title">{t('projects.task.title')}</label>
          <Global_Input
            id="task-title"
            value={title}
            maxLength={300}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="task-description">{t('projects.task.description')}</label>
          <textarea
            id="task-description"
            className="Form_Textarea"
            rows={5}
            value={description}
            placeholder={t('projects.task.markdownHint')}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="Project_Form_Row">
          <div className="Form_Field">
            <label htmlFor="task-state">{t('projects.task.state')}</label>
            <Global_Dropdown
              id="task-state"
              value={state}
              onChange={(value) => setState(String(value))}
              options={project.states.map((item) => ({ value: item.id, label: item.name }))}
            />
          </div>
          <div className="Form_Field">
            <label htmlFor="task-priority">{t('projects.task.priority')}</label>
            <Global_Dropdown
              id="task-priority"
              value={priority}
              onChange={(value) => setPriority(value as Task_Priority)}
              options={TASK_PRIORITIES.map((item) => ({ value: item, label: t(`projects.priorities.${item}`) }))}
            />
          </div>
          <div className="Form_Field">
            <label htmlFor="task-assignee">{t('projects.task.assignee')}</label>
            <Global_Dropdown
              id="task-assignee"
              value={assigneeId}
              onChange={(value) => setAssigneeId(String(value))}
              options={[
                { value: '', label: t('projects.task.nobody') },
                ...project.people.map((user) => ({ value: user.id, label: user.fullName })),
              ]}
            />
          </div>
        </div>
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button text={t('projects.task.create')} type="submit" disabled={!title.trim() || saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Task_Create_Popover;
