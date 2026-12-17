import { Injectable } from '@nestjs/common';
import { promises as dns } from 'node:dns';
import { IpGeo } from '../helpers/cyberThreatTypes';

// O ip-api.com aos lotes (sem chave, só uso não comercial; só por HTTP na versão grátis): 100 IPs por pedido e 15
// pedidos por minuto. Só lhe vão os IPs dos indicadores, nunca nada de quem usa a app.
const BATCH_URL =
  'http://ip-api.com/batch?fields=status,countryCode,city,lat,lon,as,query';
export const GEO_BATCH = 100;
// Um campo de texto da resposta (o resto conta como vazio)
const str = (value: unknown) => (typeof value === 'string' ? value : '');
const USER_AGENT =
  'IntriStock (self-hosted; https://github.com/TTiagoSousa/Intristock)';

/** Onde ficam os IPs (ip-api.com) e para que IP resolve um domínio (o DNS do servidor). */
@Injectable()
export class IpGeoRepository {
  /** Um lote; devolve os sítios e quantos pedidos ainda há nesta janela e quando ela recomeça (s). */
  async batch(ips: string[]): Promise<{
    geos: Map<string, IpGeo | null>;
    remaining: number;
    resetSeconds: number;
  }> {
    const response = await fetch(BATCH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
      body: JSON.stringify(ips.slice(0, GEO_BATCH)),
      signal: AbortSignal.timeout(30_000),
    });
    // Sem o cabeçalho não se sabe: segue (com 0 esperava um minuto depois de cada lote)
    const remaining = Number(response.headers.get('x-rl') ?? 1);
    const resetSeconds = Number(response.headers.get('x-ttl') ?? 60);
    if (response.status === 429)
      return { geos: new Map(), remaining: 0, resetSeconds };
    if (!response.ok) throw new Error(`ip-api: HTTP ${response.status}`);
    const rows = (await response.json()) as Record<string, unknown>[];
    const geos = new Map<string, IpGeo | null>();
    for (const row of rows) {
      const ip = str(row.query);
      const lat = Number(row.lat);
      const lon = Number(row.lon);
      geos.set(
        ip,
        row.status === 'success' && Number.isFinite(lat) && Number.isFinite(lon)
          ? {
              lat,
              lon,
              countryCode: str(row.countryCode),
              city: str(row.city),
              as: str(row.as),
            }
          : null,
      );
    }
    return { geos, remaining, resetSeconds };
  }

  /** O primeiro IPv4 de um domínio; nulo se não resolve. */
  async resolve(host: string): Promise<string | null> {
    try {
      const [ip] = await dns.resolve4(host);
      return ip ?? null;
    } catch {
      return null;
    }
  }
}
