import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { resolvePagination } from 'src/common/pagination';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';
import { FindCompanyInvoicesQueryDto } from '../dto/find-company-invoices-query.dto';
import { presentInvoice } from './presentInvoice';
import { todayUtc } from './todayUtc';

const day = (value?: string) =>
  value ? new Date(`${value}T00:00:00Z`) : undefined;

/** A lista paginada (10 por página) com os filtros; o `total` é o de todas as que passam. */
export async function findCompanyInvoices(
  userId: string,
  companyId: string,
  query: FindCompanyInvoicesQueryDto,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
) {
  // As abertas também as lê o formulário de um pagamento («Liquida faturas»)
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver as faturas de uma empresa que não é tua',
    permission: query.openOnly
      ? ['invoices.view', 'payments.create', 'payments.edit']
      : 'invoices.view',
  });

  const today = todayUtc();
  const { items, total } = await invoiceRepository.findPage(
    companyId,
    {
      direction: query.direction,
      status: query.status,
      supplierId: query.supplierId,
      overdue: query.overdue,
      openOnly: query.openOnly,
      from: day(query.from),
      to: day(query.to),
      q: query.q,
      today,
    },
    resolvePagination(query),
  );
  return {
    items: items.map((invoice) => presentInvoice(invoice, today)),
    total,
  };
}
