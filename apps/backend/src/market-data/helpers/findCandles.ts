import { NotFoundException } from '@nestjs/common';
import { FindCandlesDto, MAX_CANDLES } from '../dto/find-candles.dto';
import { ExchangeCandleRepository } from '../repositories/exchange-candle-repository';
import { PrismaMarketDataRepository } from '../repositories/prisma/prisma-market-data-repository';

/**
 * Um bloco de velas para o gráfico: as `limit` mais recentes antes de `to`.
 * O gráfico pede o seguinte (mais antigo) ao arrastar para a esquerda; menos
 * velas do que as pedidas quer dizer que o mercado não tem mais para trás.
 */
export async function findCandles(
  dto: FindCandlesDto,
  repository: PrismaMarketDataRepository,
  exchanges: ExchangeCandleRepository,
) {
  const instrument = await repository.findInstrumentById(dto.instrumentId);
  if (!instrument) throw new NotFoundException('Ativo não encontrado');
  const limit = dto.limit ?? MAX_CANDLES;
  // Cada corretora com a sua API de velas (sem velas, 400)
  const bars = await exchanges.findCandles(instrument, dto.interval, dto.to, limit);
  return { bars, noMore: bars.length < limit };
}
