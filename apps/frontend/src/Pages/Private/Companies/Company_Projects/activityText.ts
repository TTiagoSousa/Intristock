import type { TFunction } from 'i18next';
import type { Task_Activity } from '../../../../Hooks/Projects/projectTypes';

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const list = (value: unknown) =>
  Array.isArray(value) ? value.filter((item) => typeof item === 'string').join(', ') : '';

/**
 * O texto de uma linha do histórico (o backend só guarda o `kind` e o `data`): quem e o
 * quê, na língua da app. `day` formata as datas sem hora.
 */
export const activityText = (item: Task_Activity, t: TFunction, day: (value: string) => string) => {
  const who = item.user?.fullName ?? t(`projects.actors.${item.actor === 'user' ? 'someone' : item.actor}`);
  const data = item.data ?? {};
  const key = `projects.activity.${item.kind}`;
  let what: string;
  switch (item.kind) {
    case 'created':
      what = t(key, { state: text(data.state) });
      break;
    case 'title':
      what = t(key, { to: text(data.to) });
      break;
    case 'state':
    case 'priority': {
      const label = (value: unknown) =>
        item.kind === 'priority' ? t(`projects.priorities.${text(value) || 'none'}`) : text(value);
      what = t(key, { from: label(data.from), to: label(data.to) });
      break;
    }
    case 'assignee':
    case 'cycle':
    case 'parent':
      what = data.to ? t(key, { to: text(data.to) }) : t(`${key}None`);
      break;
    case 'start_date':
    case 'due_date':
      what = data.to ? t(key, { to: day(text(data.to)) }) : t(`${key}None`);
      break;
    case 'labels':
    case 'modules':
      what = t(key, { added: list(data.added) || '—', removed: list(data.removed) || '—' });
      break;
    case 'link_added':
    case 'link_removed':
      what = t(key, { title: text(data.title) });
      break;
    case 'relation_added':
      what = t(key, {
        key: text(data.key),
        kind: t(`projects.relations.${text(data.direction) || 'from'}.${text(data.kind) || 'relates'}`),
      });
      break;
    case 'description':
    case 'comment':
    case 'relation_removed':
      what = t(key);
      break;
    default:
      what = t('projects.activity.unknown');
  }
  return { who, what };
};
