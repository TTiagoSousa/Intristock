import { earnedMonths } from './earnedMonths';

const allocation = (seconds: number, start: string) => ({ seconds, entry: { start: new Date(start) } });

describe('earnedMonths', () => {
  it('um ganho das horas vai para o mês das horas, não para o dia em que se recebeu', () => {
    const result = earnedMonths(
      [{ id: 'i1', date: '2026-12-02', period: null }],
      [{ personalIncomeId: 'i1', allocations: [allocation(3600, '2026-11-10T10:00:00Z')] }],
    );
    expect(result.get('i1')).toEqual([{ month: '2026-11', share: 1 }]);
  });

  it('reparte pelos meses das horas, pelos segundos', () => {
    const result = earnedMonths(
      [{ id: 'i1', date: '2026-12-02', period: null }],
      [
        {
          personalIncomeId: 'i1',
          allocations: [allocation(3600, '2026-10-30T10:00:00Z'), allocation(10800, '2026-11-03T10:00:00Z')],
        },
      ],
    );
    expect(result.get('i1')).toEqual([
      { month: '2026-10', share: 0.25 },
      { month: '2026-11', share: 0.75 },
    ]);
  });

  it('o mês das horas é o de Lisboa', () => {
    // 31 out às 23h30 UTC = 31 out em Lisboa (inverno); 30 jun às 23h30 UTC = 1 jul em Lisboa (verão)
    const result = earnedMonths(
      [{ id: 'i1', date: '2026-07-02', period: null }],
      [{ personalIncomeId: 'i1', allocations: [allocation(60, '2026-06-30T23:30:00Z')] }],
    );
    expect(result.get('i1')).toEqual([{ month: '2026-07', share: 1 }]);
  });

  it('sem horas: o mês do período (um salário) ou o da data', () => {
    const result = earnedMonths(
      [
        { id: 's', date: '2026-12-02', period: '2026-11' },
        { id: 'x', date: '2026-12-02', period: '2026-06:holiday' },
        { id: 'o', date: '2026-12-02', period: 'once' },
        { id: 'n', date: '2026-12-02', period: null },
      ],
      [],
    );
    expect(result.get('s')).toEqual([{ month: '2026-11', share: 1 }]);
    expect(result.get('x')).toEqual([{ month: '2026-06', share: 1 }]);
    expect(result.get('o')).toEqual([{ month: '2026-12', share: 1 }]);
    expect(result.get('n')).toEqual([{ month: '2026-12', share: 1 }]);
  });
});
