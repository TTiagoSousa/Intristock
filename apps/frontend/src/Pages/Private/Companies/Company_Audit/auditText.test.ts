import { describe, expect, it } from 'vitest';
import { describeAuditEvent, type Audit_Formatters } from './auditText';

const texts: Record<string, string> = {
  'audit.fields.amount': 'o valor',
  'audit.fields.status': 'o estado',
  'audit.fields.supplierId': 'o fornecedor',
  'audit.entityIn.payment': 'no pagamento',
  'audit.entityThe.payment': 'o pagamento',
  'audit.entityIn.supplier': 'no fornecedor',
  'audit.entityThe.supplier': 'o fornecedor',
  'audit.entityIn.other': 'no registo',
  'audit.entityThe.other': 'o registo',
  'audit.values.status.completed': 'Concluído',
  'audit.values.status.draft': 'Rascunho',
  'audit.emptyValue': 'vazio',
  'audit.someone': 'Alguém',
};

const t = (key: string, options: Record<string, unknown> = {}) => {
  const templates: Record<string, string> = {
    'audit.sentence.create': '{{user}} criou {{target}}',
    'audit.sentence.delete': '{{user}} apagou {{target}}',
    'audit.sentence.changed': '{{user}} mudou {{target}}',
    'audit.sentence.changedValue': '{{user}} mudou {{field}} de {{from}} para {{to}} {{where}}',
    'audit.sentence.changedField': '{{user}} mudou {{field}} {{where}}',
    'audit.sentence.changedMany': '{{user}} mudou {{count}} campos {{where}}',
  };
  const template = templates[key] ?? texts[key] ?? key;
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]));
};

const f: Audit_Formatters = {
  t,
  has: (key) => key in texts,
  money: (value) => `${value.toFixed(2)} €`,
  date: (value) => value.slice(0, 10),
  dateTime: (value) => value,
};

const event = (action: string, changes: Record<string, [unknown, unknown]>, entity = 'payment') => ({
  id: 'e1',
  entity,
  entityId: 'p1',
  action,
  label: 'FT 1',
  changes,
  createdAt: '2026-12-27T10:00:00.000Z',
  user: { id: 'u1', name: 'Ana' },
});

describe('describeAuditEvent', () => {
  it('um campo: a frase com o antes e o depois', () => {
    expect(describeAuditEvent(event('status', { status: ['draft', 'completed'] }), f).summary).toBe(
      'Ana mudou o estado de Rascunho para Concluído no pagamento FT 1',
    );
  });

  it('o valor de um fornecedor em dinheiro; o de um pagamento como número (pode ser noutra moeda)', () => {
    expect(describeAuditEvent(event('update', { amount: ['100', '120'] }), f).summary).toBe(
      'Ana mudou o valor de 100 para 120 no pagamento FT 1',
    );
    expect(describeAuditEvent(event('update', { amount: [100, null] }, 'supplier'), f).summary).toBe(
      'Ana mudou o valor de 100.00 € para vazio no fornecedor FT 1',
    );
  });

  it('um id não mostra os valores', () => {
    const text = describeAuditEvent(event('update', { supplierId: ['a', 'b'] }), f);
    expect(text.summary).toBe('Ana mudou o fornecedor no pagamento FT 1');
  });

  it('vários campos: a contagem e a lista, com o nome cru sem tradução', () => {
    const text = describeAuditEvent(event('update', { amount: ['1', '2'], reference: ['A', 'B'] }), f);
    expect(text.summary).toBe('Ana mudou 2 campos no pagamento FT 1');
    expect(text.changes.map((line) => line.label)).toEqual(['o valor', 'reference']);
  });

  it('criar e apagar, e um tipo desconhecido', () => {
    expect(describeAuditEvent(event('create', {}), f).summary).toBe('Ana criou o pagamento FT 1');
    expect(describeAuditEvent({ ...event('delete', {}, 'widget'), user: null }, f).summary).toBe('Alguém apagou o registo FT 1');
  });
});
