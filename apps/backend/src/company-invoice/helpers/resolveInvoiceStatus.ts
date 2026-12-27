import { InvoiceStatus } from '../dto/create-company-invoice.dto';

/**
 * O estado que a fatura fica depois de mudar o que está pago. Um rascunho e uma cancelada
 * ficam como estão (não aceitam alocações); as outras seguem o pago: nada → `open`, uma parte →
 * `partial`, tudo (ao cêntimo) → `paid`.
 */
export function resolveInvoiceStatus(
  status: string,
  totalAmount: number,
  paidAmount: number,
): InvoiceStatus {
  if (status === 'draft' || status === 'cancelled') return status;
  if (paidAmount <= 0.004) return 'open';
  if (paidAmount >= totalAmount - 0.004) return 'paid';
  return 'partial';
}
