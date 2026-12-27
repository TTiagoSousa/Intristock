import {
  summarizeSoftwarePayments,
  SoftwarePaymentForTotals,
} from './summarizeSoftwarePayments';

const payment = (
  overrides: Partial<SoftwarePaymentForTotals>,
): SoftwarePaymentForTotals => ({
  paymentType: 'pay',
  status: 'completed',
  amount: 10,
  exchangeRate: 1,
  paymentDate: new Date('2026-12-05T00:00:00Z'),
  softwareCategory: null,
  ...overrides,
});

const today = new Date('2026-12-27T12:00:00Z');

describe('summarizeSoftwarePayments', () => {
  it('soma custos e receitas na moeda da empresa (valor × taxa)', () => {
    const result = summarizeSoftwarePayments(
      [
        payment({
          amount: 25,
          exchangeRate: 0.9,
          softwareCategory: 'store_registration',
        }),
        payment({
          paymentType: 'receive',
          amount: 100,
          exchangeRate: 1,
          softwareCategory: 'sale',
        }),
      ],
      { months: 3, today },
    );
    expect(result.totals).toEqual({
      costs: 22.5,
      income: 100,
      net: 77.5,
      count: 2,
    });
  });

  it('só conta os concluídos e não as transferências internas', () => {
    const result = summarizeSoftwarePayments(
      [
        payment({ status: 'draft' }),
        payment({ status: 'cancelled' }),
        payment({ paymentType: 'internal_transfer' }),
        payment({ amount: 5 }),
      ],
      { months: 1, today },
    );
    expect(result.totals).toEqual({ costs: 5, income: 0, net: -5, count: 1 });
  });

  it('junta por categoria, com as desconhecidas e as vazias em none', () => {
    const result = summarizeSoftwarePayments(
      [
        payment({ softwareCategory: 'domain', amount: 12 }),
        payment({ softwareCategory: 'domain', amount: 8 }),
        payment({ softwareCategory: 'whatever', amount: 1 }),
        payment({ softwareCategory: null, amount: 2 }),
      ],
      { months: 1, today },
    );
    expect(result.byCategory).toEqual([
      { category: 'domain', costs: 20, income: 0, net: -20, count: 2 },
      { category: 'none', costs: 3, income: 0, net: -3, count: 2 },
    ]);
  });

  it('dá os últimos meses com os vazios a 0 e deixa os de antes só nos totais', () => {
    const result = summarizeSoftwarePayments(
      [
        payment({ paymentDate: new Date('2026-10-31T00:00:00Z'), amount: 4 }),
        payment({
          paymentType: 'receive',
          paymentDate: new Date('2026-12-01T00:00:00Z'),
          amount: 9,
        }),
        payment({ paymentDate: new Date('2025-01-10T00:00:00Z'), amount: 50 }),
      ],
      { months: 3, today },
    );
    expect(result.byMonth).toEqual([
      { month: '2026-10', costs: 4, income: 0, net: -4 },
      { month: '2026-11', costs: 0, income: 0, net: 0 },
      { month: '2026-12', costs: 0, income: 9, net: 9 },
    ]);
    expect(result.totals.costs).toBe(54);
  });
});
