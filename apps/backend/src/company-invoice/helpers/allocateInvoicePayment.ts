import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';
import { planInvoiceAllocations } from './planInvoiceAllocations';

/**
 * Liga um pagamento a faturas: cada uma passa a ter o valor dado desse pagamento (na moeda
 * dela). Serve a página da fatura (uma) e o «Liquida faturas» do formulário de um pagamento
 * (várias). As regras estão no `planInvoiceAllocations`; o repositório confere-as com os
 * trincos postos.
 */
export async function allocateInvoicePayment(
  userId: string,
  companyId: string,
  paymentId: string,
  entries: { invoiceId: string; amount: number }[],
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes liquidar faturas de uma empresa que não é tua',
      permission: 'invoices.edit',
    },
  );
  return invoiceRepository.allocate(
    companyId,
    company.currencyId,
    paymentId,
    entries,
    planInvoiceAllocations,
    {
      periodDates: [],
      audit: { companyId, userId, entity: 'invoice', action: 'update' },
    },
  );
}
