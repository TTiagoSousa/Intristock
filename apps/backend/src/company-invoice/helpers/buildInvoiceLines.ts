import { PrismaTaxRepository } from 'src/tax/repositories/prisma/prisma-tax-repository';
import { calculatePaymentTaxes } from 'src/company-payment/helpers/calculatePaymentTaxes';
import { InvoiceLineDto } from '../dto/create-company-invoice.dto';
import { InvoiceLineInput } from '../repositories/company-invoice-repository';
import { sumInvoiceTotals } from './sumInvoiceTotals';

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * As linhas da fatura com as contas feitas aqui (nunca aceites do browser): o líquido é
 * quantidade × preço, e o imposto de cada linha é o do catálogo sobre esse líquido, com o
 * mesmo `calculatePaymentTaxes` dos pagamentos (a taxa fica congelada na linha). Devolve as
 * linhas e os totais.
 */
export async function buildInvoiceLines(
  lines: InvoiceLineDto[],
  taxRepository: PrismaTaxRepository,
) {
  const built: InvoiceLineInput[] = [];

  for (const [position, line] of lines.entries()) {
    const netAmount = round(line.quantity * line.unitPrice);
    const [tax] = line.taxId
      ? await calculatePaymentTaxes(
          netAmount,
          [{ taxId: line.taxId }],
          taxRepository,
        )
      : [];
    const taxAmount = tax ? Number(tax.taxAmount ?? 0) : 0;

    built.push({
      itemId: line.itemId ?? null,
      description: line.description.trim(),
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      netAmount,
      taxId: line.taxId ?? null,
      taxRate: tax ? tax.rate : 0,
      taxAmount,
      totalAmount: round(netAmount + taxAmount),
      position,
    });
  }

  return { lines: built, totals: sumInvoiceTotals(built) };
}
