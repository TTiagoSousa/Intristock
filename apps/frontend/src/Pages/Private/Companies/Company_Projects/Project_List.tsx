import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CLOSED_GROUPS, type Project_Detail, type Project_Task } from '../../../../Hooks/Projects/projectTypes';
import { formatDateOnly, localToday } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import * as Icon from '../../../../Imports/icons';
import Quick_Add from './Quick_Add';
import { columnTasks, initials, isOverdue } from './projectFormat';

interface Project_List_Props {
  project: Project_Detail;
  tasks: Project_Task[];
  canEdit: boolean;
  onOpen: (task: Project_Task) => void;
  onQuickAdd: (stateId: string, title: string) => Promise<unknown>;
}

/**
 * A lista: um grupo recolhível por coluna (os feitos e os cancelados começam fechados),
 * uma linha por tarefa e o "+" para criar já no grupo.
 */
const Project_List = ({ project, tasks, canEdit, onOpen, onQuickAdd }: Project_List_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const today = localToday();
  const [closed, setClosed] = useState<string[]>(() =>
    project.states.filter((state) => CLOSED_GROUPS.includes(state.group)).map((state) => state.id),
  );
  const [adding, setAdding] = useState<string | null>(null);

  const toggle = (stateId: string) =>
    setClosed((list) => (list.includes(stateId) ? list.filter((id) => id !== stateId) : [...list, stateId]));

  return (
    <div className="Card Project_List">
      {project.states.map((state) => {
        const items = columnTasks(tasks, state.id);
        const open = !closed.includes(state.id);
        return (
          <section key={state.id} className={`Project_List_Group${items.length ? '' : ' Empty'}`}>
            <header>
              <button
                type="button"
                className="Project_List_Toggle"
                aria-expanded={open}
                onClick={() => toggle(state.id)}
              >
                <span className={`Project_List_Chevron${open ? ' Open' : ''}`}>
                  <Icon.Chevron_Right />
                </span>
                <span className={`State_Dot State_${state.color}`} />
                <span className="Board_Column_Name">{state.name}</span>
                <span className="Board_Column_Count">{items.length}</span>
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="Icon_Button Tiny"
                  aria-label={t('projects.board.addIn', { state: state.name })}
                  title={t('projects.board.addIn', { state: state.name })}
                  onClick={() => {
                    setAdding(state.id);
                    setClosed((list) => list.filter((id) => id !== state.id));
                  }}
                >
                  <Icon.Plus />
                </button>
              )}
            </header>
            {open && (
              <div className="Project_List_Rows">
                {adding === state.id && (
                  <div className="Project_List_Add">
                    <Quick_Add onAdd={(title) => onQuickAdd(state.id, title)} onDone={() => setAdding(null)} />
                  </div>
                )}
                {items.map((task) => (
                  <div
                    key={task.id}
                    className="Project_List_Row"
                    role="button"
                    tabIndex={0}
                    onKeyDown={activateOnKey}
                    onClick={() => onOpen(task)}
                  >
                    <span className="Task_Key">{task.key}</span>
                    <span className="Project_List_Title">{task.title}</span>
                    <span className="Project_List_Meta">
                      {task.priority !== 'none' && (
                        <span className={`Task_Priority ${task.priority}`}>
                          {t(`projects.priorities.${task.priority}`)}
                        </span>
                      )}
                      {task.modules.slice(0, 2).map((module) => (
                        <span key={module.id} className="Task_Chip Module">
                          {module.name}
                        </span>
                      ))}
                      {task.dueDate && (
                        <span className={`Task_Due${isOverdue(task, today) ? ' Late' : ''}`}>
                          {formatDateOnly(task.dueDate, locale, { day: '2-digit', month: 'short' })}
                        </span>
                      )}
                      {task.assignee ? (
                        <span className="Task_Avatar" title={task.assignee.fullName}>
                          {initials(task.assignee.fullName)}
                        </span>
                      ) : (
                        <span className="Task_Avatar Empty" />
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};

export default Project_List;
