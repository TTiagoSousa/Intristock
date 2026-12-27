const round = (value: number) => Math.round(value * 100) / 100;

export interface Invoice_Line_Amounts {
  netAmount: number;
  taxAmount: number;
  totalAmount: number;
}

/**
 * As contas de uma linha como o backend as faz (só para mostrar; quem grava é ele): o líquido é
 * quantidade × preço arredondado a 2 casas, o imposto é a taxa sobre o líquido.
 */
export const invoiceLineAmounts = (quantity: number, unitPrice: number, taxRate: number): Invoice_Line_Amounts => {
  const netAmount = round((Number.isFinite(quantity) ? quantity : 0) * (Number.isFinite(unitPrice) ? unitPrice : 0));
  const taxAmount = round((netAmount * (Number.isFinite(taxRate) ? taxRate : 0)) / 100);
  return { netAmount, taxAmount, totalAmount: round(netAmount + taxAmount) };
};

/** Os totais da fatura: a soma das linhas. */
export const invoiceTotals = (lines: Invoice_Line_Amounts[]): Invoice_Line_Amounts => {
  const netAmount = round(lines.reduce((sum, line) => sum + line.netAmount, 0));
  const taxAmount = round(lines.reduce((sum, line) => sum + line.taxAmount, 0));
  return { netAmount, taxAmount, totalAmount: round(netAmount + taxAmount) };
};

/** Lê um número escrito à mão (com vírgula ou ponto); vazio ou inválido dá NaN. */
export const parseAmount = (value: string) => (value.trim() === '' ? Number.NaN : Number(value.replace(',', '.')));

// Uma linha a ser escrita no formulário (os números ficam em texto até se gravar)
export interface Invoice_Line_Draft {
  key: string;
  itemId: string;
  description: string;
  quantity: string;
  unitPrice: string;
  taxId: string;
}

let nextKey = 0;
export const emptyInvoiceLine = (): Invoice_Line_Draft => ({
  key: `line-${++nextKey}`,
  itemId: '',
  description: '',
  quantity: '1',
  unitPrice: '',
  taxId: '',
});
