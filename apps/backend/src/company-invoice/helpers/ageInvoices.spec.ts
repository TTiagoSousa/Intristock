import { ageInvoices, AgeingInvoice } from './ageInvoices';
import { invoiceDaysOverdue } from './invoiceDaysOverdue';

const today = new Date('2026-06-30T00:00:00Z');
const day = (value: string) => new Date(`${value}T00:00:00Z`);
const row = (overrides: Partial<AgeingInvoice>): AgeingInvoice => ({
  direction: 'payable',
  status: 'open',
  dueDate: null,
  totalAmount: 100,
  paidAmount: 0,
  currencyId: 'eur',
  ...overrides,
});

describe('ageInvoices', () => {
  it('reparte o que falta de cada fatura pelos dias de atraso', () => {
    const result = ageInvoices(
      [
        row({ dueDate: day('2026-07-10') }), // ainda não venceu
        row({ dueDate: null, totalAmount: 10 }), // sem vencimento
        row({ dueDate: day('2026-06-20'), paidAmount: 40 }), // 10 dias, faltam 60
        row({ dueDate: day('2026-05-15') }), // 46 dias
        row({ dueDate: day('2026-04-15') }), // 76 dias
        row({ dueDate: day('2026-01-01'), status: 'partial', paidAmount: 50 }), // > 90
        row({ dueDate: day('2026-01-01'), status: 'paid', paidAmount: 100 }), // paga: fora
        row({ dueDate: day('2026-01-01'), status: 'cancelled' }), // cancelada: fora
        row({
          direction: 'receivable',
          dueDate: day('2026-06-29'),
          currencyId: 'usd',
        }),
      ],
      today,
      (amount, currencyId) => (currencyId === 'usd' ? amount * 0.5 : amount),
    );
    expect(result.payable).toEqual({
      notDue: 110,
      days0to30: 60,
      days31to60: 100,
      days61to90: 100,
      days90plus: 50,
      overdue: 310,
      total: 420,
      count: 6,
      overdueCount: 4,
    });
    expect(result.receivable).toMatchObject({
      days0to30: 50,
      overdue: 50,
      total: 50,
      count: 1,
      overdueCount: 1,
    });
  });
});

describe('invoiceDaysOverdue', () => {
  it('só as por pagar com o vencimento passado', () => {
    expect(
      invoiceDaysOverdue({ status: 'open', dueDate: day('2026-06-29') }, today),
    ).toBe(1);
    expect(
      invoiceDaysOverdue({ status: 'open', dueDate: day('2026-06-30') }, today),
    ).toBe(0);
    expect(
      invoiceDaysOverdue({ status: 'paid', dueDate: day('2026-01-01') }, today),
    ).toBe(0);
    expect(
      invoiceDaysOverdue(
        { status: 'draft', dueDate: day('2026-01-01') },
        today,
      ),
    ).toBe(0);
  });
});
