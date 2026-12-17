import { Injectable } from '@nestjs/common';

const BASE_URL = 'https://firms.modaps.eosdis.nasa.gov/data/active_fire';
// As últimas 24 h do mundo, sem chave: o VIIRS do NOAA-20 (375 m) e, de reserva, o MODIS (1 km)
const FILES = {
  viirs: '/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv',
  modis: '/modis-c6.1/csv/MODIS_C6_1_Global_24h.csv',
} as const;
const USER_AGENT =
  'IntriStock (self-hosted; https://github.com/TTiagoSousa/Intristock)';
const TIMEOUT_MS = 90_000;

/** O FIRMS da NASA (Fire Information for Resource Management System): os focos de calor vistos de satélite. */
@Injectable()
export class FirmsRepository {
  async last24h(source: keyof typeof FILES): Promise<string> {
    const response = await fetch(`${BASE_URL}${FILES[source]}`, {
      headers: { Accept: 'text/csv', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(`FIRMS ${source}: HTTP ${response.status}`);
    return response.text();
  }
}
