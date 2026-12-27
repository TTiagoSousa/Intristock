import { BadRequestException } from '@nestjs/common';
import { buildInvoiceLines } from './buildInvoiceLines';
import { sumInvoiceTotals } from './sumInvoiceTotals';

const taxRepository = {
  findById: jest.fn((id: string) =>
    Promise.resolve(
      id === 'iva'
        ? { id, name: 'IVA', rate: 23, isActive: true }
        : id === 'off'
          ? { id, name: 'Antigo', rate: 6, isActive: false }
          : null,
    ),
  ),
};

describe('buildInvoiceLines', () => {
  it('calcula o líquido, o imposto do catálogo e os totais, arredondados a 2 casas', async () => {
    const { lines, totals } = await buildInvoiceLines(
      [
        {
          description: ' Horas ',
          quantity: 3,
          unitPrice: 33.333,
          taxId: 'iva',
        },
        { description: 'Portes', quantity: 1, unitPrice: 5 },
      ],
      taxRepository as never,
    );
    expect(lines[0]).toMatchObject({
      description: 'Horas',
      netAmount: 100,
      taxRate: 23,
      taxAmount: 23,
      totalAmount: 123,
      position: 0,
    });
    expect(lines[1]).toMatchObject({
      netAmount: 5,
      taxId: null,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 5,
      position: 1,
    });
    expect(totals).toEqual({ netAmount: 105, taxAmount: 23, totalAmount: 128 });
  });

  it('recusa um imposto que não existe ou está desativado', async () => {
    await expect(
      buildInvoiceLines(
        [{ description: 'x', quantity: 1, unitPrice: 1, taxId: 'nope' }],
        taxRepository as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      buildInvoiceLines(
        [{ description: 'x', quantity: 1, unitPrice: 1, taxId: 'off' }],
        taxRepository as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('sumInvoiceTotals', () => {
  it('soma as linhas sem restos de vírgula flutuante', () => {
    expect(
      sumInvoiceTotals([
        { netAmount: 0.1, taxAmount: 0.02, totalAmount: 0.12 },
        { netAmount: 0.2, taxAmount: 0.05, totalAmount: 0.25 },
      ]),
    ).toEqual({ netAmount: 0.3, taxAmount: 0.07, totalAmount: 0.37 });
  });
});
