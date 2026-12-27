import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';

/** Tira um pagamento de uma fatura: o pago e o estado dela voltam a contar-se. */
export async function unallocateInvoicePayment(
  userId: string,
  companyId: string,
  invoiceId: string,
  allocationId: string,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes mexer nas faturas de uma empresa que não é tua',
    permission: 'invoices.edit',
  });
  await invoiceRepository.unallocate(companyId, invoiceId, allocationId, {
    periodDates: [],
    audit: { companyId, userId, entity: 'invoice', action: 'update' },
  });
}
