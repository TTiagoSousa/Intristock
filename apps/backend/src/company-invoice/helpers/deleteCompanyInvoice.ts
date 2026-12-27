import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';

/** Apaga uma fatura sem pagamentos (com eles, 409). */
export async function deleteCompanyInvoice(
  userId: string,
  companyId: string,
  invoiceId: string,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes apagar faturas de uma empresa que não é tua',
    permission: 'invoices.delete',
  });
  await invoiceRepository.delete(companyId, invoiceId, {
    periodDates: [],
    audit: { companyId, userId, entity: 'invoice', action: 'delete' },
  });
}
