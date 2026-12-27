import { NotFoundException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';
import { presentInvoice } from './presentInvoice';
import { todayUtc } from './todayUtc';

/** O detalhe: as linhas (com o item e o imposto) e os pagamentos que a liquidam. */
export async function findCompanyInvoice(
  userId: string,
  companyId: string,
  invoiceId: string,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver as faturas de uma empresa que não é tua',
    permission: 'invoices.view',
  });
  const invoice = await invoiceRepository.findDetail(companyId, invoiceId);
  if (!invoice) throw new NotFoundException('Fatura não encontrada');
  return {
    ...presentInvoice(invoice, todayUtc()),
    lines: invoice.lines.map((line) => ({
      ...line,
      quantity: Number(line.quantity),
      unitPrice: Number(line.unitPrice),
      netAmount: Number(line.netAmount),
      taxAmount: Number(line.taxAmount),
      totalAmount: Number(line.totalAmount),
    })),
    payments: invoice.payments.map((allocation) => ({
      id: allocation.id,
      amount: Number(allocation.amount),
      createdAt: allocation.createdAt,
      payment: {
        ...allocation.payment,
        amount: Number(allocation.payment.amount),
        exchangeRate: Number(allocation.payment.exchangeRate),
      },
    })),
  };
}
