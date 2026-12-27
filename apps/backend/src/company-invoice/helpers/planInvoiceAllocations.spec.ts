import { BadRequestException } from '@nestjs/common';
import {
  AllocationInvoice,
  AllocationPayment,
  planInvoiceAllocations,
} from './planInvoiceAllocations';
import { resolveInvoiceStatus } from './resolveInvoiceStatus';

const payment = (
  overrides: Partial<AllocationPayment> = {},
): AllocationPayment => ({
  id: 'p1',
  companyId: 'co',
  status: 'completed',
  paymentType: 'pay',
  supplierId: 's1',
  currencyId: 'eur',
  amount: 100,
  exchangeRate: 1,
  ...overrides,
});

const invoice = (
  overrides: Partial<AllocationInvoice> = {},
): AllocationInvoice => ({
  id: 'i1',
  companyId: 'co',
  number: 'FT 1',
  direction: 'payable',
  status: 'open',
  supplierId: 's1',
  currencyId: 'eur',
  totalAmount: 80,
  ...overrides,
});

const plan = (
  p: AllocationPayment,
  invoices: AllocationInvoice[],
  entries: { invoiceId: string; amount: number }[],
  extra: {
    paidByOthers?: [string, number][];
    existing?: {
      invoiceId: string;
      amount: number;
      invoiceCurrencyId: string;
    }[];
  } = {},
) =>
  planInvoiceAllocations({
    payment: p,
    companyCurrencyId: 'eur',
    invoices: new Map(invoices.map((row) => [row.id, row])),
    paidByOthers: new Map(extra.paidByOthers ?? []),
    existing: extra.existing ?? [],
    entries,
  });

describe('planInvoiceAllocations', () => {
  it('aceita um pagamento que liquida várias faturas em parte', () => {
    expect(
      plan(
        payment(),
        [invoice(), invoice({ id: 'i2', number: 'FT 2', totalAmount: 50 })],
        [
          { invoiceId: 'i1', amount: 80 },
          { invoiceId: 'i2', amount: 20 },
        ],
      ),
    ).toEqual([
      { invoiceId: 'i1', amount: 80 },
      { invoiceId: 'i2', amount: 20 },
    ]);
  });

  it('não paga a fatura além do total (o que outros pagamentos já pagaram conta)', () => {
    expect(() =>
      plan(payment(), [invoice()], [{ invoiceId: 'i1', amount: 50 }], {
        paidByOthers: [['i1', 40]],
      }),
    ).toThrow(/só tem 40 por pagar/);
  });

  it('não usa mais do que o valor do pagamento, com as alocações que ele já tem', () => {
    expect(() =>
      plan(
        payment(),
        [invoice({ totalAmount: 500 })],
        [{ invoiceId: 'i1', amount: 70 }],
        {
          existing: [
            { invoiceId: 'other', amount: 40, invoiceCurrencyId: 'eur' },
          ],
        },
      ),
    ).toThrow(/somam 110/);
    // Mudar a própria alocação substitui-a, não soma
    expect(
      plan(payment(), [invoice()], [{ invoiceId: 'i1', amount: 70 }], {
        existing: [{ invoiceId: 'i1', amount: 60, invoiceCurrencyId: 'eur' }],
      }),
    ).toEqual([{ invoiceId: 'i1', amount: 70 }]);
  });

  it('a direção tem de bater: a pagar ↔ pagamento, a receber ↔ recebimento', () => {
    expect(() =>
      plan(
        payment({ paymentType: 'receive' }),
        [invoice()],
        [{ invoiceId: 'i1', amount: 10 }],
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      plan(
        payment(),
        [invoice({ direction: 'receivable' })],
        [{ invoiceId: 'i1', amount: 10 }],
      ),
    ).toThrow(/a receber/);
  });

  it('só um pagamento concluído, do mesmo fornecedor, numa fatura emitida', () => {
    expect(() =>
      plan(
        payment({ status: 'draft' }),
        [invoice()],
        [{ invoiceId: 'i1', amount: 10 }],
      ),
    ).toThrow(/concluído/);
    expect(() =>
      plan(
        payment({ supplierId: 's2' }),
        [invoice()],
        [{ invoiceId: 'i1', amount: 10 }],
      ),
    ).toThrow(/outro fornecedor/);
    expect(() =>
      plan(
        payment(),
        [invoice({ status: 'draft' })],
        [{ invoiceId: 'i1', amount: 10 }],
      ),
    ).toThrow(/rascunho/);
    expect(() =>
      plan(
        payment(),
        [invoice({ status: 'cancelled' })],
        [{ invoiceId: 'i1', amount: 10 }],
      ),
    ).toThrow(/cancelada/);
  });

  it('a moeda: a do pagamento, ou a fatura na da empresa com o valor × a taxa', () => {
    // Pagamento de 100 USD a 0,9 → 90 EUR para uma fatura em euros (a moeda da empresa)
    const usd = payment({ currencyId: 'usd', exchangeRate: 0.9 });
    expect(
      plan(
        usd,
        [invoice({ totalAmount: 200 })],
        [{ invoiceId: 'i1', amount: 90 }],
      ),
    ).toEqual([{ invoiceId: 'i1', amount: 90 }]);
    expect(() =>
      plan(
        usd,
        [invoice({ totalAmount: 200 })],
        [{ invoiceId: 'i1', amount: 95 }],
      ),
    ).toThrow(/somam/);
    // Uma fatura em GBP com um pagamento em USD numa empresa em euros: não
    expect(() =>
      plan(
        usd,
        [invoice({ currencyId: 'gbp' })],
        [{ invoiceId: 'i1', amount: 10 }],
      ),
    ).toThrow(/noutra moeda/);
  });
});

describe('resolveInvoiceStatus', () => {
  it('segue o pago: nada → open, uma parte → partial, tudo → paid', () => {
    expect(resolveInvoiceStatus('open', 100, 0)).toBe('open');
    expect(resolveInvoiceStatus('paid', 100, 0)).toBe('open');
    expect(resolveInvoiceStatus('open', 100, 40)).toBe('partial');
    expect(resolveInvoiceStatus('partial', 100, 100)).toBe('paid');
    expect(resolveInvoiceStatus('partial', 100, 99.999)).toBe('paid');
  });

  it('um rascunho e uma cancelada ficam como estão', () => {
    expect(resolveInvoiceStatus('draft', 100, 0)).toBe('draft');
    expect(resolveInvoiceStatus('cancelled', 100, 0)).toBe('cancelled');
  });
});
