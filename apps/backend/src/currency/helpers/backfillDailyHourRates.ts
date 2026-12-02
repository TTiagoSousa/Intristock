import { isoDay } from 'src/utils/dates';
import { PrismaCurrencyRepository } from '../repositories/prisma/prisma-currency-repository';
import { PrismaCurrencyHourRateRepository } from '../repositories/prisma/prisma-currency-hour-rate-repository';
import {
  CurrencyApiConfig,
  fetchHistoricalRates,
} from './currencyBeaconClient';
import { AVAILABLE_CURRENCIES } from './findAllCurrencies';

// Quantos dias se pedem numa volta (os outros ficam para a seguinte)
const MAX_DAYS_PER_RUN = 60;

/**
 * Até onde a última volta viu os dias todos completos: de `from` a `until` (de fora,
 * YYYY-MM-DD), com estas moedas (os ids, por ordem). Vazio no arranque.
 */
export type BackfillMemo = { from: string; until: string; currencies: string };

/**
 * Enche o passado da `CurrencyHourRate` desde o dia da primeira transação de um
 * portefólio até ontem. A CurrencyBeacon não tem horas para trás, só o
 * `historical` de cada dia: entra uma linha por dia, à meia-noite UTC. Um dia
 * em que todas as moedas já têm alguma hora não se pede (o que já está fica). Devolve quantos dias gravou.
 * Com `memo` (de quem chama, entre voltas), lembra até onde já estava tudo e daí para trás
 * não volta a contar.
 */
export async function backfillDailyHourRates(
  currencyRepository: PrismaCurrencyRepository,
  hourRateRepository: PrismaCurrencyHourRateRepository,
  apiConfig: () => Promise<CurrencyApiConfig>,
  memo?: BackfillMemo,
) {
  const first = await hourRateRepository.firstPortfolioDay();
  if (!first) return 0;

  const today = new Date(`${isoDay(new Date())}T00:00:00.000Z`);
  const start = new Date(`${isoDay(first)}T00:00:00.000Z`);
  if (start >= today) return 0;

  const currencies = (
    await Promise.all(
      AVAILABLE_CURRENCIES.map((code) =>
        currencyRepository.findByShortCode(code),
      ),
    )
  ).filter((currency) => currency !== null);
  // Os dias que a última volta já viu completos (as mesmas moedas, desde o mesmo dia ou
  // de antes) não se contam outra vez: só os de depois. Uma moeda nova ou uma transação
  // mais antiga voltam a ver tudo.
  const currencyKey = currencies
    .map((currency) => currency.id)
    .sort()
    .join(',');
  const checkFrom =
    memo &&
    memo.currencies === currencyKey &&
    memo.from <= isoDay(start) &&
    memo.until > isoDay(start)
      ? new Date(`${memo.until}T00:00:00.000Z`)
      : start;

  const have =
    checkFrom < today
      ? await hourRateRepository.daysWithRates(
          checkFrom,
          today,
          currencies.map((currency) => currency.id),
        )
      : new Set<string>();
  const missing: string[] = [];
  for (
    const day = new Date(checkFrom);
    day < today;
    day.setUTCDate(day.getUTCDate() + 1)
  )
    if (!have.has(isoDay(day))) missing.push(isoDay(day));
  if (!missing.length) {
    if (memo) {
      memo.from = isoDay(start);
      memo.until = isoDay(today);
      memo.currencies = currencyKey;
    }
    return 0;
  }

  const symbols = AVAILABLE_CURRENCIES.filter((code) => code !== 'USD');
  const config = await apiConfig();

  let saved = 0;
  for (const day of missing.slice(0, MAX_DAYS_PER_RUN)) {
    const quoted = await fetchHistoricalRates(config, 'USD', symbols, day);
    const rows = currencies
      .map((currency) => ({
        currencyId: currency.id,
        rate: currency.shortCode === 'USD' ? 1 : quoted[currency.shortCode],
      }))
      .filter((row) => row.rate && Number.isFinite(row.rate) && row.rate > 0);
    if (rows.length < currencies.length) continue;
    await hourRateRepository.saveHour(new Date(`${day}T00:00:00.000Z`), rows);
    saved += 1;
  }
  return saved;
}
