import { auditPermission, auditWhere } from './auditFilters';

describe('auditWhere', () => {
  it('só a empresa sem filtros', () => {
    expect(auditWhere('c1', {})).toEqual({ companyId: 'c1' });
  });

  it('os dias em UTC, com o "até" inclusive', () => {
    expect(auditWhere('c1', { from: '2026-12-01', to: '2026-12-31' })).toEqual({
      companyId: 'c1',
      createdAt: {
        gte: new Date('2026-12-01T00:00:00.000Z'),
        lt: new Date('2027-01-01T00:00:00.000Z'),
      },
    });
  });

  it('o registo e quem mudou; sem quem para a lista das pessoas', () => {
    const query = { entity: 'payment', entityId: 'p1', userId: 'u1' };
    expect(auditWhere('c1', query)).toEqual({
      companyId: 'c1',
      entity: 'payment',
      entityId: 'p1',
      userId: 'u1',
    });
    expect(auditWhere('c1', query, false)).toEqual({
      companyId: 'c1',
      entity: 'payment',
      entityId: 'p1',
    });
  });
});

describe('auditPermission', () => {
  it('o registo todo pede audit.view', () => {
    expect(auditPermission({})).toBe('audit.view');
    expect(auditPermission({ entity: 'payment' })).toBe('audit.view');
  });

  it('o histórico de um pagamento ou de um fornecedor também com a permissão de ver', () => {
    expect(auditPermission({ entity: 'payment', entityId: 'p1' })).toEqual([
      'audit.view',
      'payments.view',
    ]);
    expect(auditPermission({ entity: 'supplier', entityId: 's1' })).toEqual([
      'audit.view',
      'suppliers.view',
    ]);
    expect(auditPermission({ entity: 'member', entityId: 'm1' })).toBe(
      'audit.view',
    );
  });
});
