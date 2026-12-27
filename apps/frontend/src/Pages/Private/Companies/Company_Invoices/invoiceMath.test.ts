import { describe, expect, it } from 'vitest';
import { invoiceLineAmounts, invoiceTotals, parseAmount } from './invoiceMath';

describe('invoiceLineAmounts', () => {
  it('líquido = quantidade × preço, imposto sobre o líquido', () => {
    expect(invoiceLineAmounts(3, 33.333, 23)).toEqual({ netAmount: 100, taxAmount: 23, totalAmount: 123 });
  });

  it('sem imposto e com valores inválidos a zero', () => {
    expect(invoiceLineAmounts(2, 10, 0)).toEqual({ netAmount: 20, taxAmount: 0, totalAmount: 20 });
    expect(invoiceLineAmounts(Number.NaN, 10, 23)).toEqual({ netAmount: 0, taxAmount: 0, totalAmount: 0 });
  });
});

describe('invoiceTotals', () => {
  it('soma as linhas', () => {
    expect(invoiceTotals([invoiceLineAmounts(1, 10.1, 23), invoiceLineAmounts(2, 5, 6)])).toEqual({
      netAmount: 20.1,
      taxAmount: 2.92,
      totalAmount: 23.02,
    });
  });
});

describe('parseAmount', () => {
  it('aceita vírgula e ponto', () => {
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('3.2')).toBe(3.2);
    expect(parseAmount(' ')).toBeNaN();
  });
});
