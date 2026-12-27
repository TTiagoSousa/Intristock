import { ConflictException } from '@nestjs/common';
import { updateCompanyPayment } from './updateCompanyPayment';

jest.mock('src/company/helpers/assertCompanyAccess', () => ({
  assertCompanyAccess: jest.fn(() =>
    Promise.resolve({ id: 'co', currencyId: 'eur' }),
  ),
}));

const payment = {
  id: 'pay-1',
  companyId: 'co',
  partyType: 'supplier',
  paymentType: 'pay',
  status: 'completed',
  currencyId: 'eur',
  amount: 10,
  exchangeRate: 1,
  rateSource: 'same',
  paymentDate: new Date('2026-01-05T00:00:00Z'),
  softwareId: null,
  memberId: null,
  memberPayId: null,
  memberPayPeriod: null,
  items: [],
};

const setup = (links: Record<string, unknown>, movements: unknown[] = []) => {
  const paymentRepository = {
    findByIdWithItems: jest.fn(() => Promise.resolve(payment)),
    findSettledLinks: jest.fn(() =>
      Promise.resolve({
        settlement: null,
        payout: null,
        memberIncome: null,
        expense: null,
        ...links,
      }),
    ),
    updateWithEffects: jest.fn<Promise<unknown>, [string, unknown]>(() =>
      Promise.resolve({ ...payment, status: 'draft' }),
    ),
  };
  const stockRepository = {
    findAllByPaymentId: jest.fn(() => Promise.resolve(movements)),
  };
  const assetRepository = {
    findAllByPaymentId: jest.fn(() => Promise.resolve([])),
  };
  const run = () =>
    updateCompanyPayment(
      'me',
      'co',
      'pay-1',
      { status: 'draft' },
      paymentRepository as never,
      { assertPeriodOpen: jest.fn(), recordAudit: jest.fn() } as never,
      {} as never,
      {} as never,
      {} as never,
      stockRepository as never,
      assetRepository as never,
      {} as never,
    );
  return { paymentRepository, run };
};

describe('updateCompanyPayment: tirar de concluído', () => {
  it('desfaz a liquidação, o payout com o ganho de quem desfaz e a ligação da despesa, com o stock', async () => {
    const { paymentRepository, run } = setup(
      {
        settlement: { id: 's1', clientId: 'c1' },
        payout: {
          id: 'p1',
          personId: 'per1',
          personalIncome: { id: 'i1', userId: 'me' },
        },
        expense: { id: 'e1' },
      },
      [{ itemId: 'pla' }],
    );
    await run();
    const change = paymentRepository.updateWithEffects.mock.calls[0][1] as {
      clearEffects: boolean;
      unsettle: unknown;
      stockGuard: { itemIds: string[] };
      effects: unknown;
    };
    expect(change.clearEffects).toBe(true);
    expect(change.unsettle).toEqual({
      settlement: { id: 's1', clientId: 'c1' },
      payout: { id: 'p1', personId: 'per1' },
      deleteIncomeIds: ['i1'],
      unlinkExpenseId: 'e1',
    });
    // O stock da compra vê-se com o item trancado
    expect(change.stockGuard.itemIds).toEqual(['pla']);
    // Não volta a criar rasto
    expect(change.effects).toBeNull();
  });

  it('recusa (409) sem gravar nada se outro membro já o confirmou', async () => {
    const { paymentRepository, run } = setup({
      memberIncome: { id: 'i9', userId: 'other' },
    });
    await expect(run()).rejects.toThrow(ConflictException);
    expect(paymentRepository.updateWithEffects).not.toHaveBeenCalled();
  });
});
