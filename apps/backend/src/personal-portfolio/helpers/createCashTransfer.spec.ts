import { createCashTransfer } from './createCashTransfer';

const FROM = '00000000-0000-4000-8000-000000000001';
const TO = '00000000-0000-4000-8000-000000000002';

function setup(sums: { kind: string; amount: number }[], source = 'manual') {
  const created: Record<string, unknown>[][] = [];
  const repository = {
    findPortfolio: jest.fn(async (_user: string, id: string) => ({
      id,
      name: id === FROM ? 'Moey' : 'X',
      source,
    })),
    findCurrency: jest.fn(async () => ({ id: 'eur', shortCode: 'EUR' })),
    ensureCashAsset: jest.fn(async () => ({ id: 'cash-eur' })),
    sumCashByKind: jest.fn(async () => sums),
    createTransactions: jest.fn(async (rows: Record<string, unknown>[]) => {
      created.push(rows);
      return rows.map((row, i) => ({ ...row, id: `tx${i}` }));
    }),
  };
  const savings = { findPlan: jest.fn(async () => null) };
  const run = (dto: Record<string, unknown>) =>
    createCashTransfer(
      'user',
      FROM,
      {
        toPortfolioId: TO,
        date: '2026-12-30',
        currencyId: 'eur',
        ...dto,
      } as never,
      repository as never,
      savings as never,
    );
  return { run, created };
}

describe('createCashTransfer', () => {
  it('passa tudo o que há nesse dia, nas duas pontas ligadas', async () => {
    const { run, created } = setup([
      { kind: 'deposit', amount: 1000 },
      { kind: 'interest', amount: 12.345 },
      { kind: 'withdrawal', amount: 200 },
    ]);
    const result = await run({ all: true });
    expect(result.amount).toBe(812.35);
    const [out, inn] = created[0];
    expect(out).toMatchObject({
      portfolioId: FROM,
      kind: 'transfer_out',
      amount: 812.35,
      externalType: 'cash_transfer',
    });
    expect(inn).toMatchObject({
      portfolioId: TO,
      kind: 'transfer_in',
      amount: 812.35,
      externalType: 'cash_transfer',
    });
    expect(out.groupId).toBe(inn.groupId);
  });

  it('não passa mais do que há', async () => {
    const { run, created } = setup([{ kind: 'deposit', amount: 100 }]);
    await expect(run({ amount: 150 })).rejects.toThrow('Só há 100.00 EUR');
    expect(created).toHaveLength(0);
  });

  it('recusa o mesmo portefólio e os de uma corretora', async () => {
    await expect(
      setup([]).run({ toPortfolioId: FROM, amount: 1 }),
    ).rejects.toThrow('outro portefólio');
    await expect(setup([], 'api').run({ amount: 1 })).rejects.toThrow(
      'só de leitura',
    );
  });
});
