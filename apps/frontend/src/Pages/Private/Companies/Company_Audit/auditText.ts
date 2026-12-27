import type { CompanyAuditEvent } from '../../../../Hooks/Companies/useCompanyAudit';

// Os tipos de registo que o registo de alterações conhece (o filtro e os textos)
export const AUDIT_ENTITIES = [
  'payment',
  'supplier',
  'item',
  'stock_movement',
  'asset',
  'bank_account',
  'member',
  'role',
  'member_pay',
  'company',
  'module',
  'document',
] as const;

// Os campos em dinheiro (na moeda da empresa), os dias sem hora e os sim/não
const MONEY = new Set([
  'companyAmount',
  'acquisitionValue',
  'residualValue',
  'disposalValue',
  'unitCost',
  'salary',
  'grossAmount',
  'netAmount',
  'hourlyRate',
  'price',
  'total',
]);
const DATE_ONLY = new Set(['paymentDate', 'occurredAt', 'acquisitionDate', 'disposalDate', 'disposedAt', 'lockedUntil', 'startDate', 'endDate', 'dueDate', 'issueDate']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface Audit_Formatters {
  t: Translate;
  /** A chave existe nas traduções? (para os rótulos com recurso ao nome cru) */
  has: (key: string) => boolean;
  money: (value: number) => string;
  date: (value: string) => string;
  dateTime: (value: string) => string;
}

export interface Audit_Change_Line {
  field: string;
  label: string;
  from: string;
  to: string;
  // Só se diz que mudou (um id não diz nada a ninguém)
  hideValues: boolean;
}

export interface Audit_Text {
  summary: string;
  changes: Audit_Change_Line[];
}

/** O rótulo de um campo: o das traduções (`audit.fields.<campo>`) ou o nome cru. */
export const fieldLabel = (field: string, f: Audit_Formatters) =>
  f.has(`audit.fields.${field}`) ? f.t(`audit.fields.${field}`) : field;

/** Um valor de um campo, escrito para gente. */
export const auditValue = (entity: string, field: string, value: unknown, f: Audit_Formatters): string => {
  if (value === null || value === undefined || value === '') return f.t('audit.emptyValue');
  if (typeof value === 'boolean') return f.t(value ? 'audit.yes' : 'audit.no');
  if (MONEY.has(field) || (field === 'amount' && entity !== 'payment')) {
    const number = Number(value);
    if (Number.isFinite(number)) return f.money(number);
  }
  if (typeof value === 'string') {
    if (DATE_ONLY.has(field)) return f.date(value);
    if (ISO_DATETIME.test(value)) return f.dateTime(value);
    // Os estados e os tipos que já têm tradução (`audit.values.<campo>.<valor>`)
    const known = `audit.values.${field}.${value}`;
    if (f.has(known)) return f.t(known);
  }
  return String(value);
};

const hidden = (field: string, change: [unknown, unknown]) =>
  field.endsWith('Id') || change.some((value) => typeof value === 'string' && UUID.test(value));

/**
 * O texto de uma alteração: «Ana mudou o valor de 100 € para 120 € no pagamento FT 1», ou, com
 * vários campos, «Ana mudou 3 campos no pagamento FT 1» e a lista deles.
 */
export const describeAuditEvent = (event: CompanyAuditEvent, f: Audit_Formatters): Audit_Text => {
  const user = event.user?.name ?? f.t('audit.someone');
  const entityKey = f.has(`audit.entityIn.${event.entity}`) ? event.entity : 'other';
  const label = event.label ? ` ${event.label}` : '';
  const target = f.t(`audit.entityThe.${entityKey}`) + label;
  const where = f.t(`audit.entityIn.${entityKey}`) + label;

  const changes = Object.entries(event.changes ?? {}).map(([field, change]) => ({
    field,
    label: fieldLabel(field, f),
    from: auditValue(event.entity, field, change?.[0], f),
    to: auditValue(event.entity, field, change?.[1], f),
    hideValues: hidden(field, change ?? [null, null]),
  }));

  if (event.action === 'create') return { summary: f.t('audit.sentence.create', { user, target }), changes: [] };
  if (event.action === 'delete') return { summary: f.t('audit.sentence.delete', { user, target }), changes: [] };

  if (changes.length === 1) {
    const [only] = changes;
    const summary = only.hideValues
      ? f.t('audit.sentence.changedField', { user, field: only.label, where })
      : f.t('audit.sentence.changedValue', { user, field: only.label, from: only.from, to: only.to, where });
    return { summary, changes: [] };
  }
  if (changes.length === 0) return { summary: f.t('audit.sentence.changed', { user, target }), changes: [] };
  return { summary: f.t('audit.sentence.changedMany', { user, count: changes.length, where }), changes };
};
