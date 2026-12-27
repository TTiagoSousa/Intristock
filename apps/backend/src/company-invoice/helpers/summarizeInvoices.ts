import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';
import { ageInvoices } from './ageInvoices';
import { todayUtc } from './todayUtc';

/**
 * A antiguidade do que está por pagar e por receber (`ageInvoices`), na moeda da empresa: cada
 * fatura noutra moeda passa pelas cotações da tabela de moedas (unidades por dólar), como a
 * previsão dos salários.
 */
export async function summarizeInvoices(
  userId: string,
  companyId: string,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes ver as faturas de uma empresa que não é tua',
      permission: 'invoices.view',
    },
  );
  const invoices = await invoiceRepository.findOutstanding(companyId);
  const rates = await invoiceRepository.findCurrencyRates([
    company.currencyId,
    ...invoices.map((i) => i.currencyId),
  ]);
  const companyRate = rates.get(company.currencyId);
  const toCompany = (amount: number, currencyId: string) => {
    const rate = rates.get(currencyId);
    return currencyId === company.currencyId || !rate || !companyRate
      ? amount
      : (amount * companyRate) / rate;
  };

  const ageing = ageInvoices(
    invoices.map((invoice) => ({
      ...invoice,
      totalAmount: Number(invoice.totalAmount),
      paidAmount: Number(invoice.paidAmount),
    })),
    todayUtc(),
    toCompany,
  );
  return {
    currency: await invoiceRepository.findCurrency(company.currencyId),
    ...ageing,
  };
}
