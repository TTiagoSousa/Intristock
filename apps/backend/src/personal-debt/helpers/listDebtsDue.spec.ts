import { listDebtsDue } from './listDebtsDue';

type DebtInput = {
  id?: string;
  status?: string;
  direction?: string;
  openingBalance?: number;
  openingDate?: string;
  startDate?: string;
  endDate?: string | null;
  installment?: number | null;
  paymentDay?: number | null;
  interestRate?: number | null;
  movements?: { kind: string; date: string; amount: number; period?: string | null }[];
};

const date = (day: string) => new Date(`${day}T00:00:00.000Z`);
const EUR = { id: 'eur', code: 'EUR', symbol: '€' };

// Uma dívida com o que o listDebtsDue e o debtState leem (os Decimal chegam como string)
const debt = (input: DebtInput = {}) =>
  ({
    id: input.id ?? 'd1',
    name: `Dívida ${input.id ?? 'd1'}`,
    kind: 'personal',
    direction: input.direction ?? 'owe',
    status: input.status ?? 'active',
    openingBalance: String(input.openingBalance ?? 1000),
    openingDate: date(input.openingDate ?? '2026-01-01'),
    startDate: date(input.startDate ?? '2026-01-01'),
    endDate: input.endDate ? date(input.endDate) : null,
    installment: input.installment === null ? null : String(input.installment ?? 100),
    paymentDay: input.paymentDay === undefined ? 5 : input.paymentDay,
    interestRate: input.interestRate == null ? null : String(input.interestRate),
    currency: EUR,
    movements: (input.movements ?? []).map((movement, index) => ({
      id: `m${index}`,
      kind: movement.kind,
      date: date(movement.date),
      amount: String(movement.amount),
      principalPart: null,
      interestPart: null,
      feesPart: null,
      period: movement.period ?? null,
    })),
  }) as never;

// De outubro a dezembro de 2026, hoje 10 de novembro
const run = (debts: unknown[], today = '2026-11-10') =>
  listDebtsDue(debts as never, date('2026-10-01'), date('2026-12-31'), today);

describe('listDebtsDue', () => {
  it('uma por mês no dia dela, em atraso se o dia já passou', () => {
    expect(run([debt()])).toEqual([
      expect.objectContaining({ debtId: 'd1', period: '2026-10', date: '2026-10-05', overdue: true, amount: 100, interestEstimate: null }),
      expect.objectContaining({ period: '2026-11', date: '2026-11-05', overdue: true }),
      expect.objectContaining({ period: '2026-12', date: '2026-12-05', overdue: false }),
    ]);
  });

  it('no dia de hoje ainda não está em atraso', () => {
    expect(run([debt()], '2026-11-05')[1]).toMatchObject({ date: '2026-11-05', overdue: false });
  });

  it('no último dia nos meses mais curtos', () => {
    const due = listDebtsDue([debt({ paymentDay: 31 })] as never, date('2027-01-01'), date('2027-04-30'), '2027-01-01');
    expect(due.map((row) => row.date)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });

  it('menos os meses que já têm um movimento', () => {
    const due = run([debt({ movements: [{ kind: 'installment', date: '2026-11-06', amount: 100, period: '2026-11' }] })]);
    expect(due.map((row) => row.period)).toEqual(['2026-10', '2026-12']);
  });

  it('os juros do mês à TAN sobre o saldo de agora', () => {
    // 1200 a 6 %: 6 por mês
    const [first] = run([debt({ openingBalance: 1200, interestRate: 6 })]);
    expect(first.interestEstimate).toBe(6);
    expect(first.amount).toBe(100);
  });

  it('a última prestação é só o que falta, com os juros do mês', () => {
    // Faltam 50 a 12 %: 0,50 de juros
    const [first] = run([debt({ openingBalance: 50, interestRate: 12 })]);
    expect(first).toMatchObject({ amount: 50.5, interestEstimate: 0.5 });
  });

  it('não antes do início nem do registo, e não depois do fim', () => {
    expect(run([debt({ startDate: '2026-11-15' })]).map((row) => row.period)).toEqual(['2026-12']);
    expect(run([debt({ openingDate: '2026-11-20' })]).map((row) => row.period)).toEqual(['2026-12']);
    expect(run([debt({ endDate: '2026-11-30' })]).map((row) => row.period)).toEqual(['2026-10', '2026-11']);
    // O fim no próprio dia da prestação ainda a inclui
    expect(run([debt({ endDate: '2026-11-05' })]).map((row) => row.period)).toEqual(['2026-10', '2026-11']);
  });

  it('nada das que não estão ativas, sem plano ou já pagas', () => {
    expect(run([debt({ status: 'paid_off' })])).toEqual([]);
    expect(run([debt({ status: 'closed' })])).toEqual([]);
    expect(run([debt({ installment: null })])).toEqual([]);
    expect(run([debt({ paymentDay: null })])).toEqual([]);
    expect(
      run([debt({ openingBalance: 100, movements: [{ kind: 'extra', date: '2026-03-01', amount: 100 }] })]),
    ).toEqual([]);
  });

  it('as de várias dívidas por data, com a direção de cada uma', () => {
    const due = run([debt({ id: 'a', paymentDay: 20 }), debt({ id: 'b', paymentDay: 1, direction: 'lent' })]);
    expect(due.map((row) => `${row.debtId}:${row.date}`)).toEqual([
      'b:2026-10-01',
      'a:2026-10-20',
      'b:2026-11-01',
      'a:2026-11-20',
      'b:2026-12-01',
      'a:2026-12-20',
    ]);
    expect(due[0].direction).toBe('lent');
  });
});
