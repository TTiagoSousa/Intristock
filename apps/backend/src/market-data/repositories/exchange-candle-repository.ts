import { BadRequestException, Injectable } from '@nestjs/common';
import { CandleInterval } from 'src/market-data/dto/find-candles.dto';
import { BinanceCandleRepository } from './binance/binance-candle-repository';
import { BybitCandleRepository } from './bybit/bybit-candle-repository';
import { CoinbaseCandleRepository } from './coinbase/coinbase-candle-repository';
import { YahooCandleRepository } from './yahoo/yahoo-candle-repository';
import { CandleRow } from './candle-cache';

export type ExchangeMarket = { source: string; type: string; symbol: string };

// As corretoras com velas, cada uma pela sua API (o preço de agora das posições vem destas; o Yahoo também tem
// velas, para o gráfico de uma ação, mas fica de fora daí: um pedido por ação a cada leitura)
export const CANDLE_SOURCES = ['binance', 'coinbase', 'bybit'];

/**
 * As velas de um mercado de qualquer corretora que as tenha: escolhe a API pelo
 * `source`. Uma corretora sem velas é um 400, nunca outra corretora por engano.
 */
@Injectable()
export class ExchangeCandleRepository {
  constructor(
    private readonly binance: BinanceCandleRepository,
    private readonly coinbase: CoinbaseCandleRepository,
    private readonly bybit: BybitCandleRepository,
    private readonly yahoo: YahooCandleRepository,
  ) {}

  findCandles(
    market: ExchangeMarket,
    interval: CandleInterval,
    to: number | undefined,
    limit: number,
  ): Promise<CandleRow[]> {
    switch (market.source) {
      case 'binance':
        return this.binance.findCandles(market.type, market.symbol, interval, to, limit);
      case 'coinbase':
        return this.coinbase.findCandles(market.symbol, interval, to, limit);
      case 'bybit':
        return this.bybit.findCandles(market.type, market.symbol, interval, to, limit);
      case 'yahoo':
        return this.yahoo.findCandles(market.symbol, interval, to, limit);
      default:
        throw new BadRequestException('Este mercado não tem gráfico');
    }
  }
}
