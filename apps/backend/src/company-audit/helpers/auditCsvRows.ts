import { CsvColumn } from 'src/common/csv/toCsv';
import { auditView } from './findCompanyAudit';

type AuditView = ReturnType<typeof auditView>;

export interface AuditCsvRow {
  createdAt: Date;
  user: string;
  entity: string;
  entityId: string;
  action: string;
  label: string | null;
  field: string;
  before: unknown;
  after: unknown;
}

/** Uma linha por campo mudado (uma sem campo quando a alteração não tem campos, como apagar). */
export const auditCsvRows = (events: AuditView[]): AuditCsvRow[] =>
  events.flatMap((event) => {
    const base = {
      createdAt: event.createdAt,
      user: event.user?.name ?? '',
      entity: event.entity,
      entityId: event.entityId,
      action: event.action,
      label: event.label,
    };
    const fields = Object.entries(event.changes);
    if (fields.length === 0)
      return [{ ...base, field: '', before: null, after: null }];
    return fields.map(([field, [before, after]]) => ({
      ...base,
      field,
      before,
      after,
    }));
  });

export const AUDIT_CSV_COLUMNS: CsvColumn<AuditCsvRow>[] = [
  { header: 'date', value: (row) => row.createdAt },
  { header: 'user', value: (row) => row.user },
  { header: 'entity', value: (row) => row.entity },
  { header: 'entityId', value: (row) => row.entityId },
  { header: 'action', value: (row) => row.action },
  { header: 'label', value: (row) => row.label },
  { header: 'field', value: (row) => row.field },
  { header: 'before', value: (row) => row.before },
  { header: 'after', value: (row) => row.after },
];
