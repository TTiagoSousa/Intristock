const round = (value: number) => Math.round(value * 100) / 100;

export interface InvoiceLineAmounts {
  netAmount: number;
  taxAmount: number;
  totalAmount: number;
}

/** Os totais da fatura: a soma das linhas (já arredondadas a 2 casas, como as linhas). */
export function sumInvoiceTotals(lines: InvoiceLineAmounts[]) {
  const netAmount = round(lines.reduce((sum, line) => sum + line.netAmount, 0));
  const taxAmount = round(lines.reduce((sum, line) => sum + line.taxAmount, 0));
  return { netAmount, taxAmount, totalAmount: round(netAmount + taxAmount) };
}
