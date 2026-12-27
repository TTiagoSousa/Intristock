import { paymentListQuery } from './paymentListQuery';

describe('paymentListQuery (os filtros da lista dos pagamentos)', () => {
  it('sem filtros: os da empresa, do mais recente', () => {
    expect(paymentListQuery('co', {})).toEqual({
      where: { companyId: 'co' },
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
    });
  });

  it('cada filtro junta a sua condição', () => {
    const { where } = paymentListQuery('co', {
      paymentType: 'pay',
      status: 'draft',
      from: '2026-01-01',
      to: '2026-01-31',
      supplierId: 'sup',
      supplierGroupId: 'grp',
      currencyId: 'usd',
      softwareId: 'sw',
    });
    expect(where).toEqual({
      companyId: 'co',
      paymentType: 'pay',
      status: 'draft',
      paymentDate: {
        gte: new Date('2026-01-01T00:00:00Z'),
        lte: new Date('2026-01-31T00:00:00Z'),
      },
      supplierId: 'sup',
      supplier: { groupId: 'grp' },
      currencyId: 'usd',
      softwareId: 'sw',
    });
  });

  it('só uma das datas', () => {
    expect(
      paymentListQuery('co', { from: '2026-03-01' }).where.paymentDate,
    ).toEqual({
      gte: new Date('2026-03-01T00:00:00Z'),
    });
    expect(
      paymentListQuery('co', { to: '2026-03-01' }).where.paymentDate,
    ).toEqual({
      lte: new Date('2026-03-01T00:00:00Z'),
    });
  });

  it('a conta bancária é a de origem ou a de destino, e a pesquisa junta-se em E', () => {
    const { where } = paymentListQuery('co', {
      bankAccountId: 'acc',
      q: '  fatura ',
    });
    expect(where.AND).toEqual([
      {
        OR: [
          { reference: { contains: 'fatura', mode: 'insensitive' } },
          { supplier: { name: { contains: 'fatura', mode: 'insensitive' } } },
          { member: { name: { contains: 'fatura', mode: 'insensitive' } } },
        ],
      },
      { OR: [{ fromBankAccountId: 'acc' }, { toBankAccountId: 'acc' }] },
    ]);
  });

  it('a ordem pela data ou pelo valor, a subir ou a descer', () => {
    expect(paymentListQuery('co', { sort: 'date_asc' }).orderBy[0]).toEqual({
      paymentDate: 'asc',
    });
    expect(paymentListQuery('co', { sort: 'amount_desc' }).orderBy[0]).toEqual({
      amount: 'desc',
    });
    expect(paymentListQuery('co', { sort: 'amount_asc' }).orderBy[0]).toEqual({
      amount: 'asc',
    });
  });
});
