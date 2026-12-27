import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import {
  TASK_PRIORITIES,
  type Project_Detail,
  type Project_Task_Detail,
  type Task_Input,
  type Task_Priority,
} from '../../../../Hooks/Projects/projectTypes';

interface Task_Properties_Props {
  project: Project_Detail;
  task: Project_Task_Detail;
  canEdit: boolean;
  onSave: (input: Task_Input) => void;
}

/** As propriedades de uma tarefa, à direita do painel: cada mudança grava logo. */
const Task_Properties = ({ project, task, canEdit, onSave }: Task_Properties_Props) => {
  const { t } = useTranslation();
  const [label, setLabel] = useState('');
  const moduleIds = task.modules.map((module) => module.id);

  const addLabel = () => {
    const value = label.trim();
    setLabel('');
    if (!value || task.labels.some((item) => item.toLowerCase() === value.toLowerCase())) return;
    onSave({ labels: [...task.labels, value] });
  };

  const row = (id: string, name: string, control: React.ReactNode) => (
    <div className="Task_Property">
      <label htmlFor={id}>{name}</label>
      {control}
    </div>
  );

  return (
    <div className="Task_Properties">
      {row(
        'task-prop-state',
        t('projects.task.state'),
        <Global_Dropdown
          id="task-prop-state"
          value={task.state.id}
          disabled={!canEdit}
          onChange={(value) => onSave({ stateId: String(value) })}
          options={project.states.map((state) => ({ value: state.id, label: state.name }))}
        />,
      )}
      {row(
        'task-prop-priority',
        t('projects.task.priority'),
        <Global_Dropdown
          id="task-prop-priority"
          value={task.priority}
          disabled={!canEdit}
          onChange={(value) => onSave({ priority: value as Task_Priority })}
          options={TASK_PRIORITIES.map((item) => ({ value: item, label: t(`projects.priorities.${item}`) }))}
        />,
      )}
      {row(
        'task-prop-assignee',
        t('projects.task.assignee'),
        <Global_Dropdown
          id="task-prop-assignee"
          value={task.assignee?.id ?? ''}
          disabled={!canEdit}
          onChange={(value) => onSave({ assigneeId: String(value) || null })}
          options={[
            { value: '', label: t('projects.task.nobody') },
            ...project.people.map((user) => ({ value: user.id, label: user.fullName })),
          ]}
        />,
      )}
      {row(
        'task-prop-start',
        t('projects.task.startDate'),
        <Global_Input
          id="task-prop-start"
          type="date"
          disabled={!canEdit}
          value={task.startDate ?? ''}
          onChange={(event) => onSave({ startDate: event.target.value || null })}
        />,
      )}
      {row(
        'task-prop-due',
        t('projects.task.dueDate'),
        <Global_Input
          id="task-prop-due"
          type="date"
          disabled={!canEdit}
          value={task.dueDate ?? ''}
          onChange={(event) => onSave({ dueDate: event.target.value || null })}
        />,
      )}
      {project.cycles.length > 0 &&
        row(
          'task-prop-cycle',
          t('projects.task.cycle'),
          <Global_Dropdown
            id="task-prop-cycle"
            value={task.cycleId ?? ''}
            disabled={!canEdit}
            onChange={(value) => onSave({ cycleId: String(value) || null })}
            options={[
              { value: '', label: t('projects.task.noCycle') },
              ...project.cycles.map((cycle) => ({ value: cycle.id, label: cycle.name })),
            ]}
          />,
        )}
      {project.modules.length > 0 && (
        <div className="Task_Property">
          <span className="Task_Property_Label">{t('projects.task.modules')}</span>
          <div className="Task_Toggle_Chips">
            {project.modules.map((module) => {
              const on = moduleIds.includes(module.id);
              return (
                <button
                  key={module.id}
                  type="button"
                  disabled={!canEdit}
                  aria-pressed={on}
                  className={`Task_Chip Module Toggle${on ? ' On' : ''}`}
                  onClick={() =>
                    onSave({ moduleIds: on ? moduleIds.filter((id) => id !== module.id) : [...moduleIds, module.id] })
                  }
                >
                  {module.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="Task_Property">
        <span className="Task_Property_Label">{t('projects.task.labels')}</span>
        <div className="Task_Toggle_Chips">
          {task.labels.map((item) => {
            const color = project.settings.labels.find((entry) => entry.name === item)?.color ?? 0;
            return (
              <span key={item} className={`Task_Chip Label Color_${color}`}>
                {item}
                {canEdit && (
                  <button
                    type="button"
                    aria-label={t('projects.task.removeLabel', { label: item })}
                    onClick={() => onSave({ labels: task.labels.filter((entry) => entry !== item) })}
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
        </div>
        {canEdit && (
          <>
            <input
              className="Task_Label_Input"
              list="task-label-options"
              value={label}
              placeholder={t('projects.task.labelPlaceholder')}
              aria-label={t('projects.task.labelPlaceholder')}
              onChange={(event) => setLabel(event.target.value)}
              onBlur={addLabel}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addLabel();
                }
              }}
            />
            <datalist id="task-label-options">
              {project.settings.labels
                .filter((item) => !task.labels.includes(item.name))
                .map((item) => (
                  <option key={item.name} value={item.name} />
                ))}
            </datalist>
          </>
        )}
      </div>
    </div>
  );
};

export default Task_Properties;
