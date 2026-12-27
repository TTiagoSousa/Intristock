import { BadRequestException } from '@nestjs/common';

const round = (value: number) => Math.round(value * 100) / 100;
// Um cêntimo de folga nas contas de conversão
const TOLERANCE = 0.01;

export interface AllocationPayment {
  id: string;
  companyId: string;
  status: string;
  paymentType: string;
  supplierId: string | null;
  currencyId: string;
  amount: number;
  exchangeRate: number;
}

export interface AllocationInvoice {
  id: string;
  companyId: string;
  number: string;
  direction: string;
  status: string;
  supplierId: string | null;
  currencyId: string;
  totalAmount: number;
}

export interface PlanInvoiceAllocationsInput {
  payment: AllocationPayment;
  companyCurrencyId: string;
  invoices: Map<string, AllocationInvoice>;
  /** O que cada fatura já tem pago por outros pagamentos (na moeda dela) */
  paidByOthers: Map<string, number>;
  /** As alocações que o pagamento já tem (cada uma na moeda da fatura dela) */
  existing: { invoiceId: string; amount: number; invoiceCurrencyId: string }[];
  /** As que se gravam agora: o valor (na moeda da fatura) com que cada uma fica */
  entries: { invoiceId: string; amount: number }[];
}

/**
 * Confere as alocações de um pagamento a faturas antes de as gravar (com os trincos postos):
 *
 * - só um pagamento concluído liquida faturas, e na direção dela (a pagar ↔ pagamento, a
 *   receber ↔ recebimento), do mesmo fornecedor, numa fatura emitida ou paga em parte;
 * - a moeda: a do pagamento igual à da fatura (o valor é o mesmo), ou a fatura na moeda da
 *   empresa (o valor do pagamento × a taxa dele). Outra combinação é um 400;
 * - a fatura não fica paga além do total, e o pagamento não paga além do valor dele (as
 *   alocações todas, passadas à moeda do pagamento).
 *
 * Devolve as alocações a gravar.
 */
export function planInvoiceAllocations(input: PlanInvoiceAllocationsInput) {
  const {
    payment,
    companyCurrencyId,
    invoices,
    paidByOthers,
    existing,
    entries,
  } = input;
  const rate = payment.exchangeRate > 0 ? payment.exchangeRate : 1;

  if (payment.status !== 'completed') {
    throw new BadRequestException('Só um pagamento concluído liquida faturas');
  }
  if (payment.paymentType !== 'pay' && payment.paymentType !== 'receive') {
    throw new BadRequestException(
      'Uma transferência interna não liquida faturas',
    );
  }
  if (
    new Set(entries.map((entry) => entry.invoiceId)).size !== entries.length
  ) {
    throw new BadRequestException('A mesma fatura aparece duas vezes');
  }

  // O valor de uma alocação na moeda do pagamento
  const inPaymentCurrency = (amount: number, invoiceCurrencyId: string) =>
    invoiceCurrencyId === payment.currencyId ? amount : amount / rate;

  for (const entry of entries) {
    const invoice = invoices.get(entry.invoiceId);
    if (!invoice || invoice.companyId !== payment.companyId) {
      throw new BadRequestException('Fatura não encontrada');
    }
    const label = `A fatura ${invoice.number}`;
    if (
      invoice.status !== 'open' &&
      invoice.status !== 'partial' &&
      invoice.status !== 'paid'
    ) {
      throw new BadRequestException(
        invoice.status === 'draft'
          ? `${label} ainda é um rascunho: emite-a primeiro`
          : `${label} está cancelada`,
      );
    }
    const expectedType = invoice.direction === 'payable' ? 'pay' : 'receive';
    if (payment.paymentType !== expectedType) {
      throw new BadRequestException(
        invoice.direction === 'payable'
          ? `${label} é a pagar: liquida-se com um pagamento, não com um recebimento`
          : `${label} é a receber: liquida-se com um recebimento, não com um pagamento`,
      );
    }
    if (invoice.supplierId && invoice.supplierId !== payment.supplierId) {
      throw new BadRequestException(`${label} é de outro fornecedor`);
    }
    if (
      invoice.currencyId !== payment.currencyId &&
      invoice.currencyId !== companyCurrencyId
    ) {
      throw new BadRequestException(
        `${label} está noutra moeda: só se liquida com um pagamento na moeda dela ou, se ela estiver na moeda da empresa, com um pagamento em qualquer moeda`,
      );
    }
    const others = paidByOthers.get(invoice.id) ?? 0;
    if (round(others + entry.amount) > invoice.totalAmount + TOLERANCE) {
      throw new BadRequestException(
        `${label} só tem ${round(Math.max(0, invoice.totalAmount - others))} por pagar`,
      );
    }
  }

  // O pagamento não paga mais do que o valor dele: as que ficam mais as novas
  const changed = new Set(entries.map((entry) => entry.invoiceId));
  const used =
    existing
      .filter((allocation) => !changed.has(allocation.invoiceId))
      .reduce(
        (sum, allocation) =>
          sum +
          inPaymentCurrency(allocation.amount, allocation.invoiceCurrencyId),
        0,
      ) +
    entries.reduce(
      (sum, entry) =>
        sum +
        inPaymentCurrency(
          entry.amount,
          invoices.get(entry.invoiceId)!.currencyId,
        ),
      0,
    );

  if (used > payment.amount + TOLERANCE) {
    throw new BadRequestException(
      `As faturas somam ${round(used)} e o pagamento só tem ${round(payment.amount)}`,
    );
  }

  return entries.map((entry) => ({
    invoiceId: entry.invoiceId,
    amount: round(entry.amount),
  }));
}
