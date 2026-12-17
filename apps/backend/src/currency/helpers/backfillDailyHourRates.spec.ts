import { BackfillMemo, backfillDailyHourRates } from './backfillDailyHourRates';
import { fetchHistoricalRates } from './currencyBeaconClient';

jest.mock('./currencyBeaconClient', () => ({ fetchHistoricalRates: jest.fn() }));

const CODES = ['EUR', 'USD', 'GBP', 'BRL'];
const currency = (code: string) => ({ id: code.toLowerCase(), shortCode: code });

// Os repositórios a fingir: os dias completos que a base teria
const repositories = (first: string | null, complete: Set<string>, codes = CODES) => {
  const currencyRepository = {
    findByShortCode: jest.fn((code: string) => Promise.resolve(codes.includes(code) ? currency(code) : null)),
  };
  const hourRateRepository = {
    firstPortfolioDay: jest.fn(() => Promise.resolve(first ? new Date(`${first}T00:00:00.000Z`) : null)),
    daysWithRates: jest.fn((from: Date, until: Date) => {
      const days = new Set<string>();
      for (const day of complete) if (day >= from.toISOString().slice(0, 10) && day < until.toISOString().slice(0, 10)) days.add(day);
      return Promise.resolve(days);
    }),
    saveHour: jest.fn((hour: Date) => {
      complete.add(hour.toISOString().slice(0, 10));
      return Promise.resolve();
    }),
  };
  return { currencyRepository, hourRateRepository };
};

const run = (repos: ReturnType<typeof repositories>, memo?: BackfillMemo) =>
  backfillDailyHourRates(
    repos.currencyRepository as never,
    repos.hourRateRepository as never,
    () => Promise.resolve({ url: 'x', key: 'y' } as never),
    memo,
  );

describe('backfillDailyHourRates', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    jest.setSystemTime(new Date('2026-11-21T12:00:00Z'));
    (fetchHistoricalRates as jest.Mock).mockReset();
    (fetchHistoricalRates as jest.Mock).mockResolvedValue({ EUR: 0.9, GBP: 0.8, BRL: 5 });
  });
  afterEach(() => jest.useRealTimers());

  it('pede só os dias que faltam e, com tudo, lembra até onde viu', async () => {
    const repos = repositories('2026-11-17', new Set(['2026-11-17', '2026-11-19', '2026-11-20']));
    const memo: BackfillMemo = { from: '', until: '', currencies: '' };
    expect(await run(repos, memo)).toBe(1);
    expect(fetchHistoricalRates).toHaveBeenCalledWith(expect.anything(), 'USD', ['EUR', 'GBP', 'BRL'], '2026-11-18');
    // A volta seguinte já não falta nada: guarda a memória
    expect(await run(repos, memo)).toBe(0);
    expect(memo).toEqual({ from: '2026-11-17', until: '2026-11-21', currencies: 'brl,eur,gbp,usd' });
  });

  it('com a memória, só conta os dias de depois dela', async () => {
    const repos = repositories('2026-11-01', new Set());
    const memo: BackfillMemo = { from: '2026-11-01', until: '2026-11-20', currencies: 'brl,eur,gbp,usd' };
    expect(await run(repos, memo)).toBe(1);
    const [from] = repos.hourRateRepository.daysWithRates.mock.calls[0];
    expect(from.toISOString()).toBe('2026-11-20T00:00:00.000Z');
    expect(fetchHistoricalRates).toHaveBeenCalledTimes(1);
  });

  it('uma moeda nova ou uma transação mais antiga voltam a ver tudo', async () => {
    const memo: BackfillMemo = { from: '2026-11-10', until: '2026-11-21', currencies: 'eur,usd' };
    const newCurrency = repositories('2026-11-10', new Set());
    await run(newCurrency, { ...memo });
    expect(newCurrency.hourRateRepository.daysWithRates.mock.calls[0][0].toISOString()).toBe('2026-11-10T00:00:00.000Z');

    const older = repositories('2026-11-05', new Set(), ['EUR', 'USD']);
    await run(older, { ...memo });
    expect(older.hourRateRepository.daysWithRates.mock.calls[0][0].toISOString()).toBe('2026-11-05T00:00:00.000Z');
  });
});
