import { BadRequestException } from '@nestjs/common';
import { listMemberPaymentsDue } from 'src/company-member/helpers/listMemberPaymentsDue';
import { summarizeMonthlyPayments } from './summarizeMonthlyPayments';

jest.mock('src/company-member/helpers/listMemberPaymentsDue', () => ({ listMemberPaymentsDue: jest.fn() }));

const dueMock = listMemberPaymentsDue as jest.MockedFunction<typeof listMemberPaymentsDue>;

type FakePayment = { amount: number; exchangeRate: number; paymentDate: string; paymentType: 'pay' | 'receive' };

const OWNER = 'owner';

const setup = (payments: FakePayment[], memberPermissions: string[] | null = null) => {
  const companyRepository = {
    findById: jest.fn(async () => ({ id: 'co', name: 'Empresa', status: 'active', createdById: OWNER, currencyId: 'eur' })),
    findMember: jest.fn(async () =>
      memberPermissions
        ? { status: 'active', role: { permissions: memberPermissions }, extraPermissions: [], deniedPermissions: [] }
        : null,
    ),
    isModuleActive: jest.fn(async () => true),
  };
  const paymentRepository = {
    findForMonthlyTotals: jest.fn(async () =>
      payments.map((payment) => ({ ...payment, paymentDate: new Date(`${payment.paymentDate}T00:00:00Z`) })),
    ),
  };
  const memberRepository = {
    findCompanyPays: jest.fn(async () => [{ id: 'pay-1' }]),
    findPaidPeriods: jest.fn(async () => new Set<string>()),
    findCurrency: jest.fn(async () => ({ id: 'eur', rate: 0.9 })),
  };
  return {
    companyRepository,
    paymentRepository,
    memberRepository,
    run: (query: object, userId = OWNER) =>
      summarizeMonthlyPayments(
        userId,
        'co',
        query as never,
        paymentRepository as never,
        companyRepository as never,
        memberRepository as never,
      ),
  };
};

describe('summarizeMonthlyPayments', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-06-15T10:00:00Z') });
    dueMock.mockReset();
    dueMock.mockReturnValue([]);
  });
  afterEach(() => jest.useRealTimers());

  it('os últimos meses (o atual incluído) mais os de à frente, vazios a 0', async () => {
    const { run, paymentRepository } = setup([]);
    const months = await run({ months: 3, future: 1 });
    expect(months.map((month) => [month.month, month.future])).toEqual([
      ['2026-04', false],
      ['2026-05', false],
      ['2026-06', false],
      ['2026-07', true],
    ]);
    expect(months[0]).toEqual({
      month: '2026-04',
      pay: 0,
      receive: 0,
      payCount: 0,
      receiveCount: 0,
      plannedPay: 0,
      plannedCount: 0,
      future: false,
    });
    // Do dia 1 do primeiro ao último dia do último
    expect(paymentRepository.findForMonthlyTotals).toHaveBeenCalledWith('co', {
      from: new Date('2026-04-01T00:00:00Z'),
      until: new Date('2026-07-31T00:00:00Z'),
      statuses: ['completed'],
      supplierId: undefined,
      supplierGroupId: undefined,
    });
  });

  it('cada pagamento conta amount × exchangeRate na moeda da empresa', async () => {
    const { run } = setup([
      { amount: 100, exchangeRate: 0.9, paymentDate: '2026-05-03', paymentType: 'pay' },
      { amount: 50, exchangeRate: 1, paymentDate: '2026-05-20', paymentType: 'pay' },
      { amount: 33.33, exchangeRate: 1.1, paymentDate: '2026-06-01', paymentType: 'receive' },
    ]);
    const months = await run({ from: '2026-05', to: '2026-06' });
    expect(months[0]).toMatchObject({ month: '2026-05', pay: 140, payCount: 2, receive: 0 });
    // 33,33 × 1,1 = 36,663
    expect(months[1]).toMatchObject({ month: '2026-06', pay: 0, receive: 36.66, receiveCount: 1 });
  });

  it('com includeDrafts pede também os rascunhos', async () => {
    const { run, paymentRepository } = setup([]);
    await run({ from: '2026-01', to: '2026-01', includeDrafts: true });
    expect(paymentRepository.findForMonthlyTotals).toHaveBeenCalledWith(
      'co',
      expect.objectContaining({ statuses: ['completed', 'draft'] }),
    );
  });

  it('o intervalo à mão precisa das duas pontas, pela ordem, e de no máximo 60 meses', async () => {
    const { run } = setup([]);
    await expect(run({ from: '2026-01' })).rejects.toThrow(BadRequestException);
    await expect(run({ to: '2026-01' })).rejects.toThrow(BadRequestException);
    await expect(run({ from: '2026-05', to: '2026-04' })).rejects.toThrow(BadRequestException);
    await expect(run({ from: '2021-01', to: '2025-12' })).resolves.toHaveLength(60);
    await expect(run({ from: '2021-01', to: '2026-01' })).rejects.toThrow(BadRequestException);
  });

  it('a previsão: os salários e recibos por pagar, noutra moeda pela tabela de cotações', async () => {
    dueMock.mockReturnValue([
      // Salário em euros: o bruto
      { kind: 'salary', date: '2026-06-28', grossAmount: 1000, netAmount: 1000, currency: { id: 'eur', rate: 0.9 } },
      // Recibo verde em dólares: o líquido, dólar → euro = 0,9 / 1
      { kind: 'freelance', date: '2026-07-10', grossAmount: 500, netAmount: 375, currency: { id: 'usd', rate: 1 } },
    ] as never);
    const { run } = setup([]);
    const months = await run({ months: 1, future: 1 });
    expect(months[0]).toMatchObject({ month: '2026-06', plannedPay: 1000, plannedCount: 1 });
    expect(months[1]).toMatchObject({ month: '2026-07', plannedPay: 337.5, plannedCount: 1 });
  });

  it('sem previsão com um filtro de fornecedor ou de grupo', async () => {
    const { run, memberRepository } = setup([]);
    await run({ months: 1, supplierId: 's1' });
    await run({ months: 1, supplierGroupId: 'g1' });
    expect(memberRepository.findCompanyPays).not.toHaveBeenCalled();
  });

  it('sem previsão a quem não vê os salários', async () => {
    const { run, memberRepository } = setup([], ['payments.view']);
    const months = await run({ months: 1 }, 'member');
    expect(months).toHaveLength(1);
    expect(memberRepository.findCompanyPays).not.toHaveBeenCalled();
  });

  it('com salaries.view um membro vê a previsão', async () => {
    const { run, memberRepository } = setup([], ['payments.view', 'salaries.view']);
    await run({ months: 1 }, 'member');
    expect(memberRepository.findCompanyPays).toHaveBeenCalledWith('co');
  });

  it('sem payments.view não passa', async () => {
    const { run } = setup([], ['salaries.view']);
    await expect(run({ months: 1 }, 'member')).rejects.toThrow();
  });
});
