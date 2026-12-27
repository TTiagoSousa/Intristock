import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useProjectTask } from '../../../../Hooks/Projects/useProjectTask';
import { roleCan, type Project_Detail, type Task_Input } from '../../../../Hooks/Projects/projectTypes';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import * as Icon from '../../../../Imports/icons';
import Markdown from './Markdown';
import Task_Properties from './Task_Properties';
import Task_Comments from './Task_Comments';
import Task_Links from './Task_Links';
import Task_Relations from './Task_Relations';
import { activityText } from './activityText';

const TABS = ['comments', 'links', 'relations', 'activity'] as const;
type Tab = (typeof TABS)[number];

interface Task_Panel_Props {
  project: Project_Detail;
  base: string;
  taskId: string;
  onOpenTask: (taskId: string) => void;
  onClose: () => void;
  onChanged: () => void;
}

/**
 * O painel de uma tarefa, à direita: o título (muda no sítio), a descrição em Markdown,
 * as sub-tarefas, os separadores (comentários, links, relações, histórico) e as
 * propriedades. Cada mudança grava logo e atualiza o cartão no quadro.
 */
const Task_Panel = ({ project, base, taskId, onOpenTask, onClose, onChanged }: Task_Panel_Props) => {
  const { t, i18n } = useTranslation();
  const { slug } = useParams();
  const navigate = useNavigate();
  const { setAlert } = useAlert();
  const data = useProjectTask(base, taskId, onChanged);
  const { task, loading, error } = data;
  const [tab, setTab] = useState<Tab>('comments');
  const [title, setTitle] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [subtask, setSubtask] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const locale = localeOf(i18n.language);
  const day = (value: string) => formatDateOnly(value, locale, { day: '2-digit', month: 'short', year: 'numeric' });
  const when = (value: string) => new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });

  const fail = (reason: unknown) => setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
  const guard = <T,>(request: Promise<T>) =>
    request.catch((reason) => {
      fail(reason);
      throw reason;
    });
  const save = (input: Task_Input) => void guard(data.save(input)).catch(() => {});

  const canEdit = roleCan(project.role, 'edit') && !project.archivedAt;

  const openRelated = (id: string, projectId: string) => {
    if (projectId === project.id) onOpenTask(id);
    else navigate(`/Companies/${slug}/projetos/${projectId}?task=${id}`);
  };

  const saveTitle = () => {
    const value = title?.trim();
    setTitle(null);
    if (value && task && value !== task.title) save({ title: value });
  };

  const counts: Record<Tab, number> = {
    comments: task?.comments.length ?? 0,
    links: task?.links.length ?? 0,
    relations: task?.relations.length ?? 0,
    activity: task?.activity.length ?? 0,
  };

  return (
    <Popover_Shell
      onClose={onClose}
      className="Task_Panel"
      backdropClassName="Task_Panel_Backdrop"
      dirty={title !== null || description !== null || subtask !== ''}
      confirmDiscard={description !== null}
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">
            {task?.key ?? t('projects.task.loading')}
            {task?.parent && (
              <button type="button" className="Task_Parent_Link" onClick={() => onOpenTask(task.parent!.id)}>
                ↑ {task.parent.key} · {task.parent.title}
              </button>
            )}
          </span>
          {task && task.source !== 'user' && (
            <span className="Popover_Subtitle">
              {t('projects.task.fromSource', { source: t(`projects.actors.${task.source}`) })}
              {task.externalUrl && (
                <>
                  {' · '}
                  <a href={task.externalUrl} target="_blank" rel="noopener noreferrer">
                    {t('projects.task.openExternal')}
                  </a>
                </>
              )}
            </span>
          )}
        </div>
        <div className="Task_Panel_Header_Actions">
          {task && canEdit && (
            <button
              type="button"
              className="Icon_Button"
              aria-label={t('projects.task.delete')}
              title={t('projects.task.delete')}
              onClick={() => setConfirmDelete(true)}
            >
              <Icon.Trash />
            </button>
          )}
          <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.close')}>
            ×
          </button>
        </div>
      </div>

      {!task ? (
        <div className="Popover_Body Single_Column">
          <p className="Muted">{loading ? t('common.loading') : (error ?? t('projects.task.notFound'))}</p>
        </div>
      ) : (
        <div className="Task_Panel_Body">
          <div className="Task_Panel_Main">
            <input
              className="Task_Title_Input"
              value={title ?? task.title}
              readOnly={!canEdit}
              aria-label={t('projects.task.title')}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={saveTitle}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  (event.target as HTMLInputElement).blur();
                }
              }}
            />

            <section className="Task_Section">
              <div className="Task_Section_Head">
                <span className="Task_Section_Title">{t('projects.task.description')}</span>
                {canEdit && description === null && (
                  <button type="button" className="Projects_Link" onClick={() => setDescription(task.description)}>
                    {t('common.edit')}
                  </button>
                )}
              </div>
              {description !== null ? (
                <>
                  <textarea
                    className="Form_Textarea Task_Description_Input"
                    rows={8}
                    value={description}
                    placeholder={t('projects.task.markdownHint')}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                  <div className="Task_Inline_Actions">
                    <Simple_Button
                      text={t('common.cancel')}
                      variant="Ghost"
                      small
                      auto
                      onClick={() => setDescription(null)}
                    />
                    <Simple_Button
                      text={t('common.save')}
                      small
                      auto
                      onClick={() =>
                        void guard(data.save({ description }))
                          .then(() => setDescription(null))
                          .catch(() => {})
                      }
                    />
                  </div>
                </>
              ) : task.description ? (
                <Markdown text={task.description} />
              ) : (
                <p className="Muted">{t('projects.task.noDescription')}</p>
              )}
            </section>

            <section className="Task_Section">
              <div className="Task_Section_Head">
                <span className="Task_Section_Title">
                  {t('projects.task.subtasks')} <span className="Muted">{task.children.length}</span>
                </span>
              </div>
              {task.children.map((child) => (
                <button key={child.id} type="button" className="Task_Subtask" onClick={() => onOpenTask(child.id)}>
                  <span className={`State_Dot State_${child.state.color}`} title={child.state.name} />
                  <span className="Task_Key">{child.key}</span>
                  <span className="Task_Subtask_Title">{child.title}</span>
                  <span className="Muted">{child.state.name}</span>
                </button>
              ))}
              {canEdit && (
                <input
                  className="Task_Quick_Add"
                  value={subtask}
                  placeholder={t('projects.task.subtaskPlaceholder')}
                  aria-label={t('projects.task.subtaskPlaceholder')}
                  onChange={(event) => setSubtask(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || !subtask.trim()) return;
                    event.preventDefault();
                    const value = subtask.trim();
                    setSubtask('');
                    void guard(data.addSubtask(value)).catch(() => setSubtask(value));
                  }}
                />
              )}
            </section>

            <div className="Tabs Task_Tabs" role="tablist">
              {TABS.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={tab === item}
                  className={tab === item ? 'Active' : ''}
                  onClick={() => setTab(item)}
                >
                  {t(`projects.task.tabs.${item}`)} <span className="Muted">{counts[item]}</span>
                </button>
              ))}
            </div>

            {tab === 'comments' && (
              <Task_Comments
                task={task}
                role={project.role}
                canEdit={canEdit}
                onAdd={(body) => guard(data.addComment(body))}
                onEdit={(id, body) => guard(data.editComment(id, body))}
                onRemove={(id) => guard(data.removeComment(id))}
              />
            )}
            {tab === 'links' && (
              <Task_Links
                task={task}
                canEdit={canEdit}
                onAdd={(link) => guard(data.addLink(link))}
                onRemove={(id) => guard(data.removeLink(id))}
              />
            )}
            {tab === 'relations' && (
              <Task_Relations
                task={task}
                canEdit={canEdit}
                onOpen={openRelated}
                onAdd={(input) => guard(data.addRelation(input))}
                onRemove={(id) => guard(data.removeRelation(id))}
              />
            )}
            {tab === 'activity' && (
              <ul className="Task_History">
                {task.activity.map((item) => {
                  const { who, what } = activityText(item, t, day);
                  return (
                    <li key={item.id}>
                      <span>
                        <strong>{who}</strong> {what}
                      </span>
                      <span className="Muted">{when(item.createdAt)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <aside className="Task_Panel_Side">
            <Task_Properties project={project} task={task} canEdit={canEdit} onSave={save} />
            <div className="Task_Panel_Meta">
              <span>
                {t('projects.task.createdAt', {
                  date: when(task.createdAt),
                  name:
                    task.createdBy?.fullName ??
                    t(`projects.actors.${task.source === 'user' ? 'someone' : task.source}`),
                })}
              </span>
              <span>{t('projects.task.updatedAt', { date: when(task.updatedAt) })}</span>
              {task.completedAt && <span>{t('projects.task.completedAt', { date: when(task.completedAt) })}</span>}
            </div>
          </aside>
        </div>
      )}

      {confirmDelete && task && (
        <Confirm_Popover
          title={t('projects.task.deleteTitle')}
          subtitle={`${task.key} · ${task.title}`}
          message={t('projects.task.deleteMessage')}
          confirmText={t('projects.task.delete')}
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            try {
              await data.remove();
              setConfirmDelete(false);
              onClose();
            } catch (reason) {
              fail(reason);
            }
          }}
        />
      )}
    </Popover_Shell>
  );
};

export default Task_Panel;
