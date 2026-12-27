import {
  BudgetPayment,
  BudgetScopeInput,
  computeBudgetActual,
} from './computeBudgetActual';
import { budgetProgress } from './budgetProgress';

const day = (value: string) => new Date(`${value}T00:00:00Z`);
const budget = (
  overrides: Partial<BudgetScopeInput> = {},
): BudgetScopeInput => ({
  paymentType: 'pay',
  periodStart: day('2026-01-01'),
  periodEnd: day('2026-03-31'),
  scope: 'all',
  supplierId: null,
  supplierGroupId: null,
  softwareId: null,
  ...overrides,
});
const pay = (overrides: Partial<BudgetPayment> = {}): BudgetPayment => ({
  amount: 100,
  exchangeRate: 1,
  paymentDate: day('2026-02-10'),
  paymentType: 'pay',
  status: 'completed',
  supplierId: 's1',
  supplierGroupId: 'g1',
  softwareId: null,
  ...overrides,
});

describe('computeBudgetActual', () => {
  const payments = [
    pay(),
    pay({
      amount: 50,
      exchangeRate: 0.9,
      supplierId: 's2',
      supplierGroupId: null,
      softwareId: 'sw',
    }),
    pay({ paymentDate: day('2026-03-31') }), // último dia: conta
    pay({ paymentDate: day('2026-04-01') }), // fora do período
    pay({ status: 'draft' }), // só os concluídos
    pay({ paymentType: 'receive' }), // outro tipo
  ];

  it('os concluídos do tipo, dentro do período, em amount × exchangeRate', () => {
    expect(computeBudgetActual(budget(), payments)).toEqual({
      actual: 245,
      count: 3,
    });
  });

  it('pelo âmbito: fornecedor, grupo e software', () => {
    expect(
      computeBudgetActual(
        budget({ scope: 'supplier', supplierId: 's2' }),
        payments,
      ).actual,
    ).toBe(45);
    expect(
      computeBudgetActual(
        budget({ scope: 'supplier_group', supplierGroupId: 'g1' }),
        payments,
      ).actual,
    ).toBe(200);
    expect(
      computeBudgetActual(
        budget({ scope: 'software', softwareId: 'sw' }),
        payments,
      ).actual,
    ).toBe(45);
    expect(
      computeBudgetActual(budget({ paymentType: 'receive' }), payments),
    ).toEqual({ actual: 100, count: 1 });
  });
});

describe('budgetProgress', () => {
  it('a % usada, o que sobra e o aviso a partir de 80% e acima de 100%', () => {
    expect(budgetProgress(1000, 500)).toEqual({
      actual: 500,
      usedPct: 50,
      remaining: 500,
      state: 'ok',
    });
    expect(budgetProgress(1000, 800).state).toBe('warning');
    expect(budgetProgress(1000, 1000).state).toBe('warning');
    expect(budgetProgress(1000, 1200)).toEqual({
      actual: 1200,
      usedPct: 120,
      remaining: -200,
      state: 'over',
    });
  });
});
