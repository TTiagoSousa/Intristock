// O primeiro dia com velas em cada corretora: a Binance abriu em 2017, a
// Coinbase (Exchange) em 2015 e o spot da Bybit em 2021. Antes disso não há velas
const EARLIEST: Record<string, number> = {
  binance: Date.UTC(2017, 0, 1),
  coinbase: Date.UTC(2015, 0, 1),
  bybit: Date.UTC(2021, 0, 1),
};

/** O primeiro instante (ms UTC) com velas na corretora de um mercado. */
export function earliestCandle(source: string) {
  return EARLIEST[source] ?? EARLIEST.binance;
}
