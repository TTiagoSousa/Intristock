import { diffAuditFields, recordCompanyAudit } from './recordCompanyAudit';

describe('diffAuditFields', () => {
  it('guarda só o que mudou, campo a campo', () => {
    expect(diffAuditFields({ amount: '100', status: 'draft' }, { amount: '120', status: 'draft' })).toEqual({
      amount: ['100', '120'],
    });
  });

  it('num criar guarda o que há e num apagar o que havia', () => {
    expect(diffAuditFields(null, { name: 'Ana' })).toEqual({ name: [null, 'Ana'] });
    expect(diffAuditFields({ name: 'Ana' }, null)).toEqual({ name: ['Ana', null] });
  });

  it('nunca guarda segredos nem identificadores pessoais', () => {
    const changes = diffAuditFields(null, {
      name: 'Ana',
      iban: 'PT50000000000000000000000',
      taxNumber: '123456789',
      socialSecurityNumber: '11111111111',
      idDocumentNumber: '12345678',
      birthDate: new Date('1990-01-01'),
      addressLine: 'Rua X',
      password: 'x',
      apiKey: 'k',
      id: 'uuid',
      companyId: 'uuid',
    });
    expect(Object.keys(changes)).toEqual(['name']);
  });

  it('passa datas e decimais a texto e ignora objetos', () => {
    const decimal = { toFixed: () => '1.50', toString: () => '1.5' };
    expect(
      diffAuditFields(
        { paymentDate: new Date('2026-01-01T00:00:00Z'), rate: null, supplier: { name: 'A' } },
        { paymentDate: new Date('2026-01-02T00:00:00Z'), rate: decimal, supplier: { name: 'B' } },
      ),
    ).toEqual({
      paymentDate: ['2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z'],
      rate: [null, '1.5'],
    });
  });
});

describe('recordCompanyAudit', () => {
  it('não grava uma alteração sem nada mudado', async () => {
    const create = jest.fn();
    const db = { companyAuditEvent: { create } } as never;
    await recordCompanyAudit(db, {
      companyId: 'c',
      userId: 'u',
      entity: 'supplier',
      entityId: 's',
      action: 'update',
      before: { name: 'A', updatedAt: new Date(1) },
      after: { name: 'A', updatedAt: new Date(2) },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('grava a linha com o que mudou', async () => {
    const create = jest.fn();
    const db = { companyAuditEvent: { create } } as never;
    await recordCompanyAudit(db, {
      companyId: 'c',
      userId: 'u',
      entity: 'payment',
      entityId: 'p',
      action: 'delete',
      label: 'FT 1',
      before: { amount: '10' },
    });
    expect(create.mock.calls[0]).toMatchObject([
      { data: { entity: 'payment', action: 'delete', label: 'FT 1', changes: { amount: ['10', null] } } },
    ]);
  });
});
