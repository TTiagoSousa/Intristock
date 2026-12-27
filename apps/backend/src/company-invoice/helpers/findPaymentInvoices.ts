import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';

/** As faturas que um pagamento liquida e quanto de cada uma (o detalhe do pagamento). */
export async function findPaymentInvoices(
  userId: string,
  companyId: string,
  paymentId: string,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver as faturas de uma empresa que não é tua',
    permission: ['invoices.view', 'payments.view'],
  });
  const rows = await invoiceRepository.findPaymentAllocations(
    companyId,
    paymentId,
  );
  return rows.map((row) => ({
    id: row.id,
    amount: Number(row.amount),
    invoice: {
      ...row.invoice,
      totalAmount: Number(row.invoice.totalAmount),
      paidAmount: Number(row.invoice.paidAmount),
    },
  }));
}
