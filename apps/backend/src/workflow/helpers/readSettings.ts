import {
  DEFAULT_RETENTION_DAYS,
  MAX_RETENTION_DAYS,
  ON_ERROR,
  OnError,
  WorkflowSettings,
} from '../workflow.types';

/** As definições de um workflow, com os valores por omissão no que faltar ou estiver mal. */
export function readSettings(raw: unknown): WorkflowSettings {
  const settings = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const days = Number(settings.retentionDays);
  return {
    retentionDays:
      Number.isInteger(days) && days >= 1
        ? Math.min(MAX_RETENTION_DAYS, days)
        : DEFAULT_RETENTION_DAYS,
    onError: (ON_ERROR as readonly unknown[]).includes(settings.onError)
      ? (settings.onError as OnError)
      : 'stop',
  };
}
