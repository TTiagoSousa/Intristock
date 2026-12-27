import { useTranslation } from 'react-i18next';
import type { Project_Task } from '../../../../Hooks/Projects/projectTypes';
import { localeOf } from '../../../../utils/locale';
import { formatDateOnly, localToday } from '../../../../utils/dates';
import { initials, isOverdue } from './projectFormat';

interface Task_Card_Props {
  task: Project_Task;
  labelColor: (label: string) => number;
  onOpen: () => void;
  dragging?: boolean;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onDragOverCard?: (after: boolean) => void;
}

/**
 * Um cartão do quadro: a chave, a prioridade, o título, os módulos e as etiquetas, o
 * prazo (atrasado a cor própria), as sub-tarefas, os comentários e o responsável.
 */
const Task_Card = ({ task, labelColor, onOpen, dragging, onDragStart, onDragEnd, onDragOverCard }: Task_Card_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);

  return (
    <div
      className={`Task_Card${dragging ? ' Dragging' : ''}`}
      role="button"
      tabIndex={0}
      draggable={Boolean(onDragStart)}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', task.id);
        onDragStart?.();
      }}
      onDragEnd={onDragEnd}
      onDragOver={(event) => {
        if (!onDragOverCard) return;
        event.preventDefault();
        const box = event.currentTarget.getBoundingClientRect();
        onDragOverCard(event.clientY > box.top + box.height / 2);
      }}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
      }}
    >
      <div className="Task_Card_Top">
        <span className="Task_Key">{task.key}</span>
        {task.source !== 'user' && <span className="Task_Source">{t(`projects.actors.${task.source}`)}</span>}
        {task.priority !== 'none' && (
          <span className={`Task_Priority ${task.priority}`}>{t(`projects.priorities.${task.priority}`)}</span>
        )}
      </div>
      <span className="Task_Card_Title">{task.title}</span>
      {(task.modules.length > 0 || task.labels.length > 0) && (
        <div className="Task_Chips">
          {task.modules.map((module) => (
            <span key={module.id} className="Task_Chip Module">
              {module.name}
            </span>
          ))}
          {task.labels.map((label) => (
            <span key={label} className={`Task_Chip Label Color_${labelColor(label)}`}>
              {label}
            </span>
          ))}
        </div>
      )}
      <div className="Task_Card_Bottom">
        {task.dueDate && (
          <span className={`Task_Due${isOverdue(task, localToday()) ? ' Late' : ''}`}>
            {formatDateOnly(task.dueDate, locale, { day: '2-digit', month: 'short' })}
          </span>
        )}
        {task.counts.children > 0 && (
          <span className="Task_Meta">{t('projects.card.children', { count: task.counts.children })}</span>
        )}
        {task.counts.comments > 0 && (
          <span className="Task_Meta">{t('projects.card.comments', { count: task.counts.comments })}</span>
        )}
        {task.assignee && (
          <span className="Task_Avatar" title={task.assignee.fullName}>
            {initials(task.assignee.fullName)}
          </span>
        )}
      </div>
    </div>
  );
};

export default Task_Card;
