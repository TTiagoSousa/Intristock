import type { TFunction } from 'i18next';
import type { Email_Rule_Input } from '../../../../Hooks/Companies/useGoogle';

const quoted = (values: string[]) => values.map((value) => `«${value}»`).join(', ');

/** O tempo do arquivar numa frase curta: «30 min», «4 h», «3 dias». */
export const archiveDelay = (rule: Email_Rule_Input, t: TFunction): string | null => {
  const minutes = rule.removeFromInboxAfterMinutes;
  if (minutes != null) return minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;
  if (rule.removeFromInboxAfterDays != null)
    return t('connectedApps.rules.summary.days', { count: rule.removeFromInboxAfterDays });
  return null;
};

/** A regra numa frase, como no MyHomeLab: quando (as condições) e o que faz. */
export const ruleSummary = (rule: Email_Rule_Input, t: TFunction): string => {
  const key = (name: string, options?: Record<string, unknown>) => t(`connectedApps.rules.summary.${name}`, options);
  const conditions = [
    rule.fromContains.length ? key('from', { values: quoted(rule.fromContains) }) : null,
    rule.subjectContains.length ? key('subject', { values: quoted(rule.subjectContains) }) : null,
    rule.keywords.length ? key('keywords', { values: quoted(rule.keywords) }) : null,
  ].filter((part): part is string => Boolean(part));
  const filters = [
    rule.excludeKeywords.length ? key('exclude', { values: quoted(rule.excludeKeywords) }) : null,
    rule.hasAttachment === true
      ? key('withAttachment')
      : rule.hasAttachment === false
        ? key('withoutAttachment')
        : null,
    rule.mailKind === 'bulk' ? key('bulk') : rule.mailKind === 'direct' ? key('direct') : null,
  ].filter((part): part is string => Boolean(part));
  const joiner = rule.conditionLogic === 'any' ? key('or') : key('and');
  const when = [conditions.length ? conditions.join(joiner) : key('everything'), ...filters].join(', ');

  const paths = rule.labelPaths.map((entry) => entry.path.trim()).filter(Boolean);
  const delay = archiveDelay(rule, t);
  const actions = [
    paths.length ? key('labels', { values: paths.join(', ') }) : null,
    rule.removeFromInbox ? (delay ? key('archiveAfter', { time: delay }) : key('archive')) : null,
    rule.markAsRead || (rule.removeFromInbox && rule.markAsReadOnRemove) ? key('read') : null,
    rule.markAsImportant ? key('important') : null,
    rule.markAsStarred ? key('star') : null,
  ].filter((part): part is string => Boolean(part));
  const does = actions.length ? actions.join(', ') : key('nothing');
  return key('line', { when, does }) + (rule.stopProcessing ? ` ${key('stop')}` : '');
};
