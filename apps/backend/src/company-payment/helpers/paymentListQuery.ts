import { Prisma } from 'src/generated/prisma/client/client';
import { CompanyPaymentListFilters } from '../repositories/company-payment-repository';

/**
 * Os filtros da lista dos pagamentos em `where` e `orderBy` do Prisma. Cada
 * filtro que vem junta uma condição (todas têm de se cumprir); sem nenhum, são
 * os pagamentos todos da empresa, do mais recente. O valor ordena-se na moeda
 * de cada pagamento; no mesmo dia ou valor, o mais recente gravado primeiro.
 */
export function paymentListQuery(
  companyId: string,
  filters: CompanyPaymentListFilters,
) {
  const and: Prisma.CompanyPaymentWhereInput[] = [];
  const q = filters.q?.trim();

  if (q) {
    const contains = { contains: q, mode: 'insensitive' as const };
    and.push({
      OR: [
        { reference: contains },
        { supplier: { name: contains } },
        { member: { name: contains } },
      ],
    });
  }
  if (filters.bankAccountId) {
    and.push({
      OR: [
        { fromBankAccountId: filters.bankAccountId },
        { toBankAccountId: filters.bankAccountId },
      ],
    });
  }

  const paymentDate: Prisma.DateTimeFilter = {};
  if (filters.from) paymentDate.gte = new Date(`${filters.from}T00:00:00Z`);
  if (filters.to) paymentDate.lte = new Date(`${filters.to}T00:00:00Z`);

  const where: Prisma.CompanyPaymentWhereInput = {
    companyId,
    ...(filters.paymentType ? { paymentType: filters.paymentType } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.from || filters.to ? { paymentDate } : {}),
    ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
    ...(filters.supplierGroupId
      ? { supplier: { groupId: filters.supplierGroupId } }
      : {}),
    ...(filters.currencyId ? { currencyId: filters.currencyId } : {}),
    ...(filters.softwareId ? { softwareId: filters.softwareId } : {}),
    ...(and.length > 0 ? { AND: and } : {}),
  };

  const sort = filters.sort ?? 'date_desc';
  const direction: Prisma.SortOrder = sort.endsWith('_asc') ? 'asc' : 'desc';
  const orderBy: Prisma.CompanyPaymentOrderByWithRelationInput[] = [
    sort.startsWith('amount')
      ? { amount: direction }
      : { paymentDate: direction },
    { createdAt: 'desc' },
    { id: 'asc' },
  ];

  return { where, orderBy };
}
