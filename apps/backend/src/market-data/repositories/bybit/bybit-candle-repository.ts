import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CandleInterval } from 'src/market-data/dto/find-candles.dto';
import { CandleCache, CandleRow } from '../candle-cache';

const KLINES = 'https://api.bybit.com/v5/market/kline';

const TIMEOUT_MS = 15_000;

// Os intervalos da Bybit: minutos em número, o dia e a semana em letra
const INTERVALS: Record<CandleInterval, string> = {
  '1m': '1',
  '3m': '3',
  '5m': '5',
  '15m': '15',
  '30m': '30',
  '1h': '60',
  '2h': '120',
  '4h': '240',
  '1d': 'D',
  '1w': 'W',
};

// [início ms, "open", "high", "low", "close", "volume", "turnover"], tudo em texto
type Kline = [string, string, string, string, string, string, string];

interface KlineResponse {
  retCode: number;
  retMsg: string;
  result?: { list?: Kline[] };
}

/**
 * As velas da API pública da Bybit (v5), já no intervalo pedido, como as da
 * Binance: em cache, e pedidos iguais ao mesmo tempo partilham a ida. Só o
 * spot por agora (`category=spot`). A Bybit devolve-as da mais recente para a
 * mais antiga e põe os erros no corpo (`retCode`), mesmo com HTTP 200.
 */
@Injectable()
export class BybitCandleRepository {
  private readonly logger = new Logger(BybitCandleRepository.name);
  private readonly cache = new CandleCache();

  findCandles(
    type: string,
    symbol: string,
    interval: CandleInterval,
    to: number | undefined,
    limit: number,
  ): Promise<CandleRow[]> {
    const key = `${type}:${symbol}:${interval}:${to ?? 'now'}:${limit}`;
    return this.cache.get(key, interval, () =>
      this.fetchCandles(type, symbol, interval, to, limit),
    );
  }

  private async fetchCandles(
    type: string,
    symbol: string,
    interval: CandleInterval,
    to: number | undefined,
    limit: number,
  ): Promise<CandleRow[]> {
    if (type !== 'spot') {
      throw new BadRequestException('Da Bybit só há velas do spot');
    }
    const url = new URL(KLINES);
    url.searchParams.set('category', 'spot');
    url.searchParams.set('symbol', symbol);
    url.searchParams.set('interval', INTERVALS[interval]);
    url.searchParams.set('limit', String(limit));
    // O `end` é inclusivo: a vela que abre em `to` fica de fora
    if (to !== undefined) url.searchParams.set('end', String(to * 1000 - 1));

    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (error) {
      this.logger.warn(`A Bybit não respondeu: ${String(error)}`);
      throw new ServiceUnavailableException('As velas não estão disponíveis');
    }

    // 403 com o limite de pedidos do IP; 429 por precaução
    if (response.status === 403 || response.status === 429) {
      this.logger.warn(`A Bybit pediu para esperar (HTTP ${response.status})`);
      throw new ServiceUnavailableException(
        'A Bybit está a limitar os pedidos. Tenta daqui a um minuto',
      );
    }
    if (!response.ok) {
      this.logger.warn(`A Bybit respondeu HTTP ${response.status}`);
      throw new ServiceUnavailableException('As velas não estão disponíveis');
    }

    const body = (await response.json()) as KlineResponse;
    // 10006: demasiados pedidos; 10001: parâmetros (o mercado não existe)
    if (body.retCode === 10006) {
      throw new ServiceUnavailableException(
        'A Bybit está a limitar os pedidos. Tenta daqui a um minuto',
      );
    }
    if (body.retCode !== 0) {
      this.logger.warn(`A Bybit recusou ${symbol}: ${body.retCode} ${body.retMsg}`);
      throw new BadRequestException('A Bybit não tem velas deste mercado');
    }

    return (body.result?.list ?? [])
      .map(
        ([start, open, high, low, close, volume]): CandleRow => [
          Number(start) / 1000,
          Number(open),
          Number(high),
          Number(low),
          Number(close),
          Number(volume),
        ],
      )
      .reverse();
  }
}
