import { allocatePayAmount } from './allocatePayAmount';
import { entryPayValue } from './entryPayValue';
import { payoutCredit } from './payoutCredit';

const entry = (id: string, seconds: number, clientId = 'cl1', payoutSeconds = 0) =>
  ({
    id,
    connectionId: 'c1',
    start: new Date('2026-11-01T09:00:00Z'),
    end: new Date('2026-11-01T11:00:00Z'),
    seconds,
    description: null,
    billable: true,
    clientId,
    personId: 'p1',
    client: { id: clientId, name: 'Cliente', hourlyRate: 10, billing: 'freelance', withholdingPct: null, rates: [] },
    project: null,
    person: { id: 'p1', name: 'Ana', billableRate: null, memberId: null, userId: null, payRate: null, payWithholdingPct: null },
    paidSeconds: 0,
    payoutSeconds,
  }) as never;

const open = (...entries: ReturnType<typeof entry>[]) => entries.map((e) => ({ entry: e, value: entryPayValue(e) }));

describe('allocatePayAmount', () => {
  it('paga as mais antigas até o valor acabar; a última em parte', () => {
    // 1 h e 1 h a 10 €/h, 15 € → a primeira toda e meia hora da segunda
    const { chosen, left } = allocatePayAmount(open(entry('a', 3600), entry('b', 3600)), 15);
    expect(chosen.map(({ entry: e, value }) => [(e as { id: string }).id, value.unpaidSeconds])).toEqual([
      ['a', 3600],
      ['b', 1800],
    ]);
    expect(left).toBe(0);
  });

  it('o total arredondado paga o registo todo (sem deixar segundos por pagar)', () => {
    // 16 510 s a 10 €/h = 45,8611 €; quem paga escreve 45,86
    const { chosen, left } = allocatePayAmount(open(entry('a', 16510)), 45.86);
    expect(chosen.map(({ value }) => value.unpaidSeconds)).toEqual([16510]);
    expect(left).toBe(0);
  });

  it('o que passa das horas sobra', () => {
    const { chosen, left } = allocatePayAmount(open(entry('a', 9720)), 50);
    expect(chosen).toHaveLength(1);
    expect(left).toBe(23);
  });
});

describe('payoutCredit', () => {
  it('o bruto menos o valor das horas pagas, no cliente delas', () => {
    // 2h42m a 10 €/h = 27 € pagos com 50 €
    expect(payoutCredit(50, [{ seconds: 9720, entry: entry('a', 9720) }])).toEqual({ amount: 23, clientId: 'cl1' });
  });

  it('horas de vários clientes: gasta-se em quaisquer', () => {
    const credit = payoutCredit(30, [
      { seconds: 3600, entry: entry('a', 3600, 'cl1') },
      { seconds: 3600, entry: entry('b', 3600, 'cl2') },
    ]);
    expect(credit).toEqual({ amount: 10, clientId: null });
  });

  it('pago à justa ou a menos: sem adiantado', () => {
    expect(payoutCredit(10, [{ seconds: 3600, entry: entry('a', 3600) }]).amount).toBe(0);
    expect(payoutCredit(5, [{ seconds: 3600, entry: entry('a', 3600) }]).amount).toBe(0);
  });
});
