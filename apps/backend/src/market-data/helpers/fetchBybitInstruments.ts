import axios from 'axios';
import { RemoteInstrument } from './syncInstruments';

const INSTRUMENTS = 'https://api.bybit.com/v5/market/instruments-info';

const TIMEOUT_MS = 60_000;

// Os pares em dólar estável, como na Binance, e em euro (USDC/EUR, BTC/EUR: o que se compra com euros)
export const BYBIT_QUOTES = ['USDT', 'USDC', 'EUR'];

interface BybitSpotInstrument {
  symbol: string;
  baseCoin: string;
  quoteCoin: string;
  status: string;
  lotSizeFilter: {
    basePrecision: string;
    minOrderQty: string;
    minOrderAmt: string;
  };
  priceFilter: { tickSize: string };
}

interface InstrumentsResponse {
  retCode: number;
  retMsg: string;
  result?: { list?: BybitSpotInstrument[]; nextPageCursor?: string };
}

// Antes de abrir conta como suspenso; fechado já saiu
const instrumentStatus = (status: string): RemoteInstrument['status'] => {
  if (status === 'Trading') return 'trading';
  if (status === 'Closed') return 'delisted';
  return 'halted';
};

/**
 * Os mercados spot da Bybit (API pública v5, sem chave), no formato do
 * catálogo: cada par (BTCUSDT) é um Instrument e a moeda base o Asset (o mesmo
 * BTC da Binance). O passo e os mínimos vão no `metadata` com os nomes da
 * Binance. Os futuros ficam para depois.
 */
export async function fetchBybitInstruments(): Promise<RemoteInstrument[]> {
  const items: BybitSpotInstrument[] = [];
  let cursor = '';
  // O spot vem numa página; o cursor fica para o caso de a Bybit passar a paginar
  for (let page = 0; page < 20; page += 1) {
    const { data } = await axios.get<InstrumentsResponse>(INSTRUMENTS, {
      timeout: TIMEOUT_MS,
      headers: { 'User-Agent': 'IntriStock' },
      params: { category: 'spot', limit: 1000, ...(cursor ? { cursor } : {}) },
    });
    if (data.retCode !== 0) {
      throw new Error(`Bybit ${data.retCode}: ${data.retMsg}`);
    }
    items.push(...(data.result?.list ?? []));
    cursor = data.result?.nextPageCursor ?? '';
    if (!cursor) break;
  }

  return items
    .filter((item) => BYBIT_QUOTES.includes(item.quoteCoin))
    .map(
      (item): RemoteInstrument => ({
        ticker: item.baseCoin,
        assetClass: 'alternative',
        subClass: 'crypto',
        type: 'spot',
        symbol: item.symbol,
        quote: item.quoteCoin,
        status: instrumentStatus(item.status),
        expiresAt: null,
        metadata: {
          tickSize: item.priceFilter.tickSize,
          stepSize: item.lotSizeFilter.basePrecision,
          minQty: item.lotSizeFilter.minOrderQty,
          minNotional: item.lotSizeFilter.minOrderAmt,
        },
      }),
    );
}
