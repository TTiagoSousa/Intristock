import { BadRequestException } from '@nestjs/common';
import { calculatePaymentTaxes, deriveBaseFromGross, sumTaxAmounts } from './calculatePaymentTaxes';

type FakeTax = { id: string; name: string; rate: number; isActive: boolean };

// Só o findById, que é o que as contas leem
const taxes = (...list: FakeTax[]) => {
  const byId = new Map(list.map((tax) => [tax.id, tax]));
  return { findById: jest.fn(async (id: string) => byId.get(id) ?? null) } as never;
};

const IVA: FakeTax = { id: 'iva', name: 'IVA', rate: 23, isActive: true };
const SELO: FakeTax = { id: 'selo', name: 'Selo', rate: 10, isActive: true };
const FIXO: FakeTax = { id: 'fixo', name: 'Fixo', rate: 0, isActive: true };
const OLD: FakeTax = { id: 'old', name: 'Antigo', rate: 5, isActive: false };

describe('calculatePaymentTaxes', () => {
  it('sobre a base do pagamento (o caso normal do IVA)', async () => {
    expect(await calculatePaymentTaxes(100, [{ taxId: 'iva' }], taxes(IVA))).toEqual([
      { taxId: 'iva', calculationType: 'on_paid_amount', rate: 23, netAmount: 100, taxAmount: 23, totalAmount: 123 },
    ]);
  });

  it('a taxa da linha fica congelada, mesmo a 0', async () => {
    const [atLine] = await calculatePaymentTaxes(100, [{ taxId: 'iva', rate: 13 }], taxes(IVA));
    expect(atLine.rate).toBe(13);
    expect(atLine.taxAmount).toBe(13);
    const [atZero] = await calculatePaymentTaxes(100, [{ taxId: 'iva', rate: 0 }], taxes(IVA));
    expect(atZero.rate).toBe(0);
    expect(atZero.taxAmount).toBe(0);
  });

  it('em cascata: sobre o total da linha anterior (imposto sobre imposto)', async () => {
    const lines = await calculatePaymentTaxes(
      100,
      [{ taxId: 'iva' }, { taxId: 'selo', calculationType: 'on_previous_row_total' }],
      taxes(IVA, SELO),
    );
    // 10 % de 123
    expect(lines[1]).toMatchObject({ netAmount: 123, taxAmount: 12.3, totalAmount: 135.3 });
    expect(sumTaxAmounts(lines)).toBe(35.3);
  });

  it('sobre a base da linha anterior', async () => {
    const lines = await calculatePaymentTaxes(
      200,
      [{ taxId: 'iva' }, { taxId: 'selo', calculationType: 'on_previous_row_amount' }],
      taxes(IVA, SELO),
    );
    expect(lines[1]).toMatchObject({ netAmount: 200, taxAmount: 20, totalAmount: 220 });
  });

  it('o tipo real é um montante fixo, sem percentagem', async () => {
    const [line] = await calculatePaymentTaxes(
      100,
      [{ taxId: 'fixo', calculationType: 'real', taxAmount: 7.5, rate: 50 }],
      taxes(FIXO),
    );
    expect(line).toMatchObject({ netAmount: 100, taxAmount: 7.5, totalAmount: 107.5 });
  });

  it('arredonda o dinheiro a 2 casas', async () => {
    // 10,01 × 23 % = 2,3023
    const [line] = await calculatePaymentTaxes(10.01, [{ taxId: 'iva' }], taxes(IVA));
    expect(line.taxAmount).toBe(2.3);
    expect(line.totalAmount).toBe(12.31);
  });

  it('sem arredondar quando se pede', async () => {
    const [line] = await calculatePaymentTaxes(10.01, [{ taxId: 'iva' }], taxes(IVA), { round: false });
    expect(line.taxAmount).toBeCloseTo(2.3023, 10);
  });

  it('recusa um imposto que não existe ou desativado', async () => {
    await expect(calculatePaymentTaxes(100, [{ taxId: 'nope' }], taxes(IVA))).rejects.toThrow(BadRequestException);
    await expect(calculatePaymentTaxes(100, [{ taxId: 'old' }], taxes(OLD))).rejects.toThrow(BadRequestException);
  });

  it('recusa a linha anterior na primeira linha', async () => {
    for (const calculationType of ['on_previous_row_amount', 'on_previous_row_total'] as const) {
      await expect(
        calculatePaymentTaxes(100, [{ taxId: 'selo', calculationType }], taxes(SELO)),
      ).rejects.toThrow(BadRequestException);
    }
  });

  it('recusa o real sem montante', async () => {
    await expect(
      calculatePaymentTaxes(100, [{ taxId: 'fixo', calculationType: 'real' }], taxes(FIXO)),
    ).rejects.toThrow(BadRequestException);
  });

  it('sem linhas, nada', async () => {
    expect(await calculatePaymentTaxes(100, [], taxes())).toEqual([]);
  });
});

describe('deriveBaseFromGross', () => {
  it('sem impostos o bruto é a base', async () => {
    expect(await deriveBaseFromGross(123, [], taxes())).toBe(123);
  });

  it('123 com IVA a 23 % → 100', async () => {
    expect(await deriveBaseFromGross(123, [{ taxId: 'iva' }], taxes(IVA))).toBeCloseTo(100, 9);
  });

  it('em cascata: 1,23 b + 10 % × 1,23 b = 1,353 b', async () => {
    const base = await deriveBaseFromGross(
      135.3,
      [{ taxId: 'iva' }, { taxId: 'selo', calculationType: 'on_previous_row_total' }],
      taxes(IVA, SELO),
    );
    expect(base).toBeCloseTo(100, 9);
  });

  it('com um imposto fixo: bruto = 1,23 b + 5', async () => {
    const base = await deriveBaseFromGross(
      128,
      [{ taxId: 'iva' }, { taxId: 'fixo', calculationType: 'real', taxAmount: 5 }],
      taxes(IVA, FIXO),
    );
    expect(base).toBeCloseTo(100, 9);
  });

  it('não arredonda (quem chama decide)', async () => {
    // 100 / 1,23 = 81,3008…
    const base = await deriveBaseFromGross(100, [{ taxId: 'iva' }], taxes(IVA));
    expect(base).toBeCloseTo(100 / 1.23, 9);
    expect(Math.round(base * 100) / 100).not.toBe(base);
  });

  it('a base calculada volta a dar o bruto', async () => {
    const lines = [{ taxId: 'iva' }, { taxId: 'selo', calculationType: 'on_previous_row_amount' as const }];
    const base = await deriveBaseFromGross(250, lines, taxes(IVA, SELO));
    const computed = await calculatePaymentTaxes(base, lines, taxes(IVA, SELO), { round: false });
    const tax = computed.reduce((sum, line) => sum + Number(line.taxAmount), 0);
    expect(base + tax).toBeCloseTo(250, 9);
  });
});
