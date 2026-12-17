import { applySettlementCredit } from './applySettlementCredit';

type FakeSettlement = { id: string; clientId: string; personId: string | null; seconds: number; fromDate: Date | null };

// Um registo faturável de um cliente que se cobra, com o que já tem pago
const entry = (id: string, seconds: number, paidSeconds = 0, billable = true) => ({
  id,
  seconds,
  paidSeconds,
  payoutSeconds: 0,
  billable,
  client: { id: 'cl1', name: 'Cliente', hourlyRate: 40, billing: 'invoice', withholdingPct: null },
  project: null,
  person: null,
});

const fakeRepository = (
  settlements: FakeSettlement[],
  allocated: Record<string, number>,
  entries: ReturnType<typeof entry>[],
) => {
  const locks: string[] = [];
  const added: { settlementId: string; allocations: { entryId: string; seconds: number }[] }[] = [];
  const tx = {
    settlementAllocatedSeconds: jest.fn(async (id: string) => allocated[id] ?? 0),
    findClientEntries: jest.fn(async () => entries),
    addAllocations: jest.fn(async (settlementId: string, allocations: { entryId: string; seconds: number }[]) => {
      added.push({ settlementId, allocations });
      // O que se alocou deixa de estar por pagar para a liquidação seguinte
      for (const allocation of allocations) {
        const target = entries.find((row) => row.id === allocation.entryId);
        if (target) target.paidSeconds += allocation.seconds;
      }
    }),
  };
  const repository = {
    findSettlementsWithCredit: jest.fn(async () => settlements),
    locked: jest.fn(async (key: string, work: (inner: typeof tx) => Promise<number>) => {
      locks.push(key);
      return work(tx);
    }),
  };
  return { repository, tx, locks, added };
};

describe('applySettlementCredit', () => {
  it('gasta o adiantado nas horas por pagar mais antigas, com o cadeado do cliente', async () => {
    // Pagou 3 h; 1 h já estava gasta → sobram 2 h (7200 s)
    const { repository, tx, locks, added } = fakeRepository(
      [{ id: 's1', clientId: 'cl1', personId: null, seconds: 10800, fromDate: null }],
      { s1: 3600 },
      [entry('a', 3600, 1800), entry('b', 3600), entry('c', 3600)],
    );
    const total = await applySettlementCredit('conn', repository as never);
    expect(total).toBe(7200);
    expect(locks).toEqual(['settle:cl1']);
    expect(added).toEqual([
      {
        settlementId: 's1',
        allocations: [
          { entryId: 'a', seconds: 1800 },
          { entryId: 'b', seconds: 3600 },
          { entryId: 'c', seconds: 1800 },
        ],
      },
    ]);
    expect(tx.findClientEntries).toHaveBeenCalledWith('cl1', null, undefined);
  });

  it('sem nada por gastar não lê os registos', async () => {
    const { repository, tx } = fakeRepository(
      [{ id: 's1', clientId: 'cl1', personId: null, seconds: 3600, fromDate: null }],
      { s1: 3600 },
      [entry('a', 3600)],
    );
    expect(await applySettlementCredit('conn', repository as never)).toBe(0);
    expect(tx.findClientEntries).not.toHaveBeenCalled();
    expect(tx.addAllocations).not.toHaveBeenCalled();
  });

  it('sem horas por pagar não grava nada (o adiantado fica)', async () => {
    const { repository, tx } = fakeRepository(
      [{ id: 's1', clientId: 'cl1', personId: 'p1', seconds: 3600, fromDate: null }],
      {},
      [entry('a', 3600, 3600), entry('free', 3600, 0, false)],
    );
    expect(await applySettlementCredit('conn', repository as never)).toBe(0);
    expect(tx.addAllocations).not.toHaveBeenCalled();
    expect(tx.findClientEntries).toHaveBeenCalledWith('cl1', 'p1', undefined);
  });

  it('o fromDate conta-se como um dia de Lisboa, não à meia-noite UTC', async () => {
    const { repository, tx } = fakeRepository(
      [
        // Verão: Lisboa está em UTC+1, o dia começa às 23:00 UTC da véspera
        { id: 'summer', clientId: 'cl1', personId: null, seconds: 60, fromDate: new Date('2026-07-10T00:00:00Z') },
        // Inverno: UTC+0
        { id: 'winter', clientId: 'cl2', personId: null, seconds: 60, fromDate: new Date('2026-01-10T00:00:00Z') },
      ],
      {},
      [],
    );
    await applySettlementCredit('conn', repository as never);
    expect(tx.findClientEntries).toHaveBeenNthCalledWith(1, 'cl1', null, new Date('2026-07-09T23:00:00Z'));
    expect(tx.findClientEntries).toHaveBeenNthCalledWith(2, 'cl2', null, new Date('2026-01-10T00:00:00Z'));
  });

  it('cada liquidação pela ordem, cada uma com o seu cadeado, e soma o total', async () => {
    const { repository, locks, added } = fakeRepository(
      [
        { id: 's1', clientId: 'cl1', personId: null, seconds: 1000, fromDate: null },
        { id: 's2', clientId: 'cl1', personId: null, seconds: 5000, fromDate: null },
      ],
      {},
      [entry('a', 3600)],
    );
    // A 1.ª leva 1000 s; a 2.ª só encontra os 2600 s que faltam
    expect(await applySettlementCredit('conn', repository as never)).toBe(3600);
    expect(locks).toEqual(['settle:cl1', 'settle:cl1']);
    expect(added.map((row) => [row.settlementId, row.allocations])).toEqual([
      ['s1', [{ entryId: 'a', seconds: 1000 }]],
      ['s2', [{ entryId: 'a', seconds: 2600 }]],
    ]);
  });
});
