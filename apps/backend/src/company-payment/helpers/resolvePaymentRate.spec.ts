import { BadRequestException } from '@nestjs/common';
import { findExchangeRate } from 'src/currency/helpers/findExchangeRate';
import { resolvePaymentRate } from './resolvePaymentRate';

jest.mock('src/currency/helpers/findExchangeRate', () => ({ findExchangeRate: jest.fn() }));

const marketRate = findExchangeRate as jest.MockedFunction<typeof findExchangeRate>;
const lookup = { currencyRepository: {}, rateRepository: {}, apiConfig: jest.fn() } as never;
const day = new Date('2026-11-20T00:00:00Z');

describe('resolvePaymentRate', () => {
  beforeEach(() => marketRate.mockReset());

  it('na moeda da empresa: 1, mesmo com o valor à mão', async () => {
    expect(await resolvePaymentRate('eur', 'eur', 100, day, 93, lookup)).toEqual({ exchangeRate: 1, rateSource: 'same' });
    expect(marketRate).not.toHaveBeenCalled();
  });

  it('com o valor do extrato: companyAmount / amount, sem o ruído da vírgula flutuante', async () => {
    const rate = await resolvePaymentRate('usd', 'eur', 100, day, 93.1, lookup);
    expect(rate).toEqual({ exchangeRate: 0.931, rateSource: 'manual' });
    // amount × exchangeRate volta a dar o valor escrito (aos cêntimos, em vírgula flutuante)
    expect(Math.round(100 * rate.exchangeRate * 100) / 100).toBe(93.1);
    expect(marketRate).not.toHaveBeenCalled();
  });

  it('a taxa manual não se arredonda a poucas casas', async () => {
    const rate = await resolvePaymentRate('usd', 'eur', 3, day, 1, lookup);
    expect(rate.exchangeRate).toBeCloseTo(1 / 3, 14);
  });

  it('um pagamento de 0 com o valor à mão é recusado', async () => {
    await expect(resolvePaymentRate('usd', 'eur', 0, day, 10, lookup)).rejects.toThrow(BadRequestException);
  });

  it('sem o valor à mão: a cotação do dia do pagamento', async () => {
    marketRate.mockResolvedValue(0.92);
    expect(await resolvePaymentRate('usd', 'eur', 100, day, undefined, lookup)).toEqual({
      exchangeRate: 0.92,
      rateSource: 'market',
    });
    expect(marketRate).toHaveBeenCalledWith('usd', 'eur', day, {}, {}, expect.any(Function));
  });
});
