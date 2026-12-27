import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../Contexts/Auth_Context';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import type { Project_Task_Detail, Project_Role } from '../../../../Hooks/Projects/projectTypes';
import { localeOf } from '../../../../utils/locale';
import Markdown from './Markdown';

interface Task_Comments_Props {
  task: Project_Task_Detail;
  role: Project_Role;
  canEdit: boolean;
  onAdd: (body: string) => Promise<unknown>;
  onEdit: (commentId: string, body: string) => Promise<unknown>;
  onRemove: (commentId: string) => Promise<unknown>;
}

/** Os comentários (em Markdown), a caixa nova e mudar ou apagar os próprios. */
const Task_Comments = ({ task, role, canEdit, onAdd, onEdit, onRemove }: Task_Comments_Props) => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const when = (value: string) =>
    new Date(value).toLocaleString(localeOf(i18n.language), { dateStyle: 'medium', timeStyle: 'short' });

  const run = async (request: () => Promise<unknown>) => {
    setSaving(true);
    try {
      await request();
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="Task_Comments">
      {task.comments.length === 0 && <p className="Muted">{t('projects.comments.empty')}</p>}
      {task.comments.map((comment) => {
        const mine = comment.user?.id === user?.id;
        const author =
          comment.user?.fullName ?? t(`projects.actors.${comment.author === 'user' ? 'someone' : comment.author}`);
        return (
          <div key={comment.id} className="Task_Comment">
            <div className="Task_Comment_Head">
              <strong>{author}</strong>
              <span className="Muted">{when(comment.createdAt)}</span>
              {canEdit && (mine || role === 'admin') && editing?.id !== comment.id && (
                <span className="Task_Comment_Actions">
                  {mine && (
                    <button type="button" onClick={() => setEditing({ id: comment.id, body: comment.body })}>
                      {t('common.edit')}
                    </button>
                  )}
                  <button type="button" onClick={() => void run(() => onRemove(comment.id))}>
                    {t('common.delete')}
                  </button>
                </span>
              )}
            </div>
            {editing?.id === comment.id ? (
              <div className="Task_Comment_Edit">
                <textarea
                  className="Form_Textarea"
                  rows={3}
                  value={editing.body}
                  onChange={(event) => setEditing({ id: comment.id, body: event.target.value })}
                />
                <div className="Task_Inline_Actions">
                  <Simple_Button
                    text={t('common.cancel')}
                    variant="Ghost"
                    small
                    auto
                    onClick={() => setEditing(null)}
                  />
                  <Simple_Button
                    text={t('common.save')}
                    small
                    auto
                    disabled={!editing.body.trim() || saving}
                    onClick={async () => {
                      if (await run(() => onEdit(comment.id, editing.body))) setEditing(null);
                    }}
                  />
                </div>
              </div>
            ) : (
              <Markdown text={comment.body} />
            )}
          </div>
        );
      })}
      {canEdit && (
        <div className="Task_Comment_New">
          <textarea
            className="Form_Textarea"
            rows={3}
            value={body}
            placeholder={t('projects.comments.placeholder')}
            aria-label={t('projects.comments.placeholder')}
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="Task_Inline_Actions">
            <Simple_Button
              text={t('projects.comments.send')}
              small
              auto
              disabled={!body.trim() || saving}
              onClick={async () => {
                if (await run(() => onAdd(body))) setBody('');
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Task_Comments;
