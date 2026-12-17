import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CandleInterval } from 'src/market-data/dto/find-candles.dto';
import {
  fetchYahooCandles,
  YahooError,
} from 'src/market-data/helpers/yahooClient';
import { CandleCache, CandleRow, INTERVAL_MS } from '../candle-cache';

const DAY_MS = 86_400_000;

// Os intervalos que o Yahoo tem (os outros não: 3m, 2h, 4h) e até quando dá para trás
const INTERVALS: Partial<
  Record<
    CandleInterval,
    { yahoo: string; maxBackDays?: number; maxWindowDays?: number }
  >
> = {
  '1m': { yahoo: '1m', maxBackDays: 29, maxWindowDays: 7 },
  '5m': { yahoo: '5m', maxBackDays: 59 },
  '15m': { yahoo: '15m', maxBackDays: 59 },
  '30m': { yahoo: '30m', maxBackDays: 59 },
  '1h': { yahoo: '60m', maxBackDays: 729 },
  '1d': { yahoo: '1d' },
  '1w': { yahoo: '1wk' },
};

// A bolsa só abre umas horas por dia e não ao fim de semana: para ter N velas pede-se uma janela maior
const SPAN_FACTOR: Partial<Record<CandleInterval, number>> = {
  '1d': 1.5,
  '1w': 1.05,
};
const INTRADAY_FACTOR = 5.5;
// Quantas vezes a janela duplica à procura das velas que faltam
const WIDEN_TRIES = 3;

/**
 * As velas das ações e dos ETF, do Yahoo (API não oficial, sem chave), para o gráfico de um ativo. O Yahoo pede-se por
 * datas e não por número de velas: pede-se uma janela à medida (as horas de bolsa, os fins de semana) e, se vierem
 * menos do que as pedidas, uma maior, até ao limite de história que ele tem em cada intervalo. Em cache como as outras.
 */
@Injectable()
export class YahooCandleRepository {
  private readonly logger = new Logger(YahooCandleRepository.name);
  private readonly cache = new CandleCache();

  findCandles(
    symbol: string,
    interval: CandleInterval,
    to: number | undefined,
    limit: number,
  ): Promise<CandleRow[]> {
    const key = `${symbol}:${interval}:${to ?? 'now'}:${limit}`;
    return this.cache.get(key, interval, () =>
      this.fetchCandles(symbol, interval, to, limit),
    );
  }

  private async fetchCandles(
    symbol: string,
    interval: CandleInterval,
    to: number | undefined,
    limit: number,
  ): Promise<CandleRow[]> {
    const spec = INTERVALS[interval];
    if (!spec)
      throw new BadRequestException('Este intervalo não existe nas ações');
    const now = Date.now();
    const end = Math.min(to !== undefined ? to * 1000 : now, now);
    const earliest = spec.maxBackDays ? now - spec.maxBackDays * DAY_MS : 0;
    if (end <= earliest) return [];

    let span =
      limit *
      INTERVAL_MS[interval] *
      (SPAN_FACTOR[interval] ?? INTRADAY_FACTOR);
    if (spec.maxWindowDays) span = Math.min(span, spec.maxWindowDays * DAY_MS);
    let rows: CandleRow[] = [];
    for (let attempt = 0; attempt <= WIDEN_TRIES; attempt += 1) {
      const start = Math.max(end - span, earliest);
      try {
        rows = (
          await fetchYahooCandles(
            symbol,
            spec.yahoo,
            new Date(start),
            new Date(end),
          )
        ).filter((row) => row[0] * 1000 < end);
      } catch (error) {
        this.logger.warn(
          `O Yahoo não deu as velas de ${symbol}: ${String(error)}`,
        );
        if (error instanceof YahooError && error.status === 404)
          throw new BadRequestException('O Yahoo não tem velas deste mercado');
        throw new ServiceUnavailableException('As velas não estão disponíveis');
      }
      // Chegam, ou já não há mais para trás (o limite do Yahoo, ou a janela máxima do minuto)
      if (rows.length >= limit || start <= earliest || spec.maxWindowDays)
        break;
      span *= 2;
    }
    return rows.slice(-limit);
  }
}
