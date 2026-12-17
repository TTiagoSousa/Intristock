import {
  clientPaymentEstimator,
  endOfNextMonth,
} from './clientPaymentEstimator';
import { listTimeTrackingIncomesDue } from './listTimeTrackingIncomesDue';

describe('clientPaymentEstimator', () => {
  it('sem histórico, o fim do mês seguinte', () => {
    const estimate = clientPaymentEstimator([], new Map());
    expect(estimate('c1', '2026-11-10')).toEqual({
      date: '2026-12-31',
      estimated: false,
    });
    expect(estimate(null, '2026-01-31')).toEqual({
      date: '2026-02-28',
      estimated: false,
    });
    expect(endOfNextMonth('2026-12-05')).toBe('2027-01-31');
  });

  it('um cliente mensal paga no dia e no mês a seguir que costuma', () => {
    const estimate = clientPaymentEstimator(
      [
        {
          clientId: 'c1',
          entryDay: '2026-09-10',
          paidAt: '2026-10-02',
          seconds: 3600,
        },
        {
          clientId: 'c1',
          entryDay: '2026-10-20',
          paidAt: '2026-11-02',
          seconds: 7200,
        },
      ],
      new Map([['c1', 'monthly']]),
    );
    expect(estimate('c1', '2026-12-15')).toEqual({
      date: '2027-01-02',
      estimated: true,
    });
  });

  it('um cliente que paga as horas demora os dias que costuma (mediana pesada pelas horas)', () => {
    const estimate = clientPaymentEstimator(
      [
        {
          clientId: 'c1',
          entryDay: '2026-11-01',
          paidAt: '2026-11-11',
          seconds: 7200,
        },
        {
          clientId: 'c1',
          entryDay: '2026-11-05',
          paidAt: '2026-11-08',
          seconds: 600,
        },
      ],
      new Map([['c1', 'hours']]),
    );
    expect(estimate('c1', '2026-12-01')).toEqual({
      date: '2026-12-11',
      estimated: true,
    });
  });
});

const entry = (input: {
  seconds: number;
  paidSeconds: number;
  payoutSeconds: number;
  clientId?: string;
}) =>
  ({
    id: 'e1',
    connectionId: 'k1',
    start: new Date('2026-11-10T10:00:00Z'),
    end: null,
    seconds: input.seconds,
    description: null,
    billable: true,
    clientId: input.clientId ?? 'c1',
    personId: 'p1',
    client: {
      id: input.clientId ?? 'c1',
      name: 'Cliente',
      hourlyRate: 10,
      billing: 'invoice',
      withholdingPct: null,
    },
    project: null,
    person: {
      id: 'p1',
      name: 'Ana',
      billableRate: null,
      memberId: null,
      userId: 'u1',
      payRate: null,
      payWithholdingPct: null,
      payPct: 50,
    },
    paidSeconds: input.paidSeconds,
    payoutSeconds: input.payoutSeconds,
    company: { id: 'co', name: 'Empresa', slug: 'empresa' },
    currency: { id: 'eur', shortCode: 'EUR', symbol: '€', rate: 1 },
  }) as never;

describe('listTimeTrackingIncomesDue', () => {
  it('divide o mês no que o cliente já pagou e no que falta ele pagar, à % da pessoa', () => {
    // 3 h: o cliente pagou 2 h, a pessoa já recebeu 1 h → 1 h pronta e 1 h à espera do cliente
    const due = listTimeTrackingIncomesDue(
      [entry({ seconds: 10800, paidSeconds: 7200, payoutSeconds: 3600 })],
      '2026-11',
      '2026-11',
      () => ({ date: '2026-12-20', estimated: true }),
    );
    expect(
      due.map((row) => [
        row.part,
        row.seconds,
        row.grossAmount,
        row.date,
        row.estimated,
      ]),
    ).toEqual([
      ['hours', 3600, 5, '2026-11-30', false],
      ['hours_client', 3600, 5, '2026-12-20', true],
    ]);
    expect(due[1].client).toEqual({ id: 'c1', name: 'Cliente' });
  });

  it('as pagas à pessoa antes de o cliente pagar ficam fora; o resto espera pelo cliente', () => {
    const due = listTimeTrackingIncomesDue(
      [entry({ seconds: 7200, paidSeconds: 0, payoutSeconds: 3600 })],
      '2026-11',
      '2026-11',
    );
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({
      part: 'hours_client',
      seconds: 3600,
      date: '2026-12-31',
      estimated: false,
    });
  });
});
