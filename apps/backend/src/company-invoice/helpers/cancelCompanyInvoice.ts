import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';
import { presentInvoice } from './presentInvoice';
import { todayUtc } from './todayUtc';

/** Cancela uma fatura sem pagamentos (com eles, 409: tiram-se primeiro). */
export async function cancelCompanyInvoice(
  userId: string,
  companyId: string,
  invoiceId: string,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes cancelar faturas de uma empresa que não é tua',
    permission: 'invoices.edit',
  });
  const invoice = await invoiceRepository.cancel(companyId, invoiceId, {
    periodDates: [],
    audit: { companyId, userId, entity: 'invoice', action: 'status' },
  });
  return presentInvoice(invoice, todayUtc());
}
