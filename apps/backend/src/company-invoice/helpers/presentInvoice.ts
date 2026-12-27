import { Prisma } from 'src/generated/prisma/client/client';
import { invoiceDaysOverdue } from './invoiceDaysOverdue';

const round = (value: number) => Math.round(value * 100) / 100;

type Money = Prisma.Decimal | number;

/**
 * Uma fatura como o ecrã a lê: os valores em números, o que falta pagar (`outstanding`) e o
 * atraso, calculado do `dueDate` (`overdue`, `daysOverdue`).
 */
export function presentInvoice<
  T extends {
    status: string;
    dueDate: Date | null;
    netAmount: Money;
    taxAmount: Money;
    totalAmount: Money;
    paidAmount: Money;
  },
>(invoice: T, today: Date) {
  const totalAmount = Number(invoice.totalAmount);
  const paidAmount = Number(invoice.paidAmount);
  const daysOverdue = invoiceDaysOverdue(invoice, today);
  return {
    ...invoice,
    netAmount: Number(invoice.netAmount),
    taxAmount: Number(invoice.taxAmount),
    totalAmount,
    paidAmount,
    outstanding:
      invoice.status === 'open' || invoice.status === 'partial'
        ? round(Math.max(0, totalAmount - paidAmount))
        : 0,
    overdue: daysOverdue > 0,
    daysOverdue,
  };
}
