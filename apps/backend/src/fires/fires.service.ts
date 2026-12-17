import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { FirmsRepository } from './repositories/firms-repository';
import { parseFirmsCsv } from './helpers/parseFirmsCsv';
import { FiresResponse } from './helpers/fireTypes';

// O FIRMS junta as passagens novas ao longo do dia: lê-se outra vez de meia em meia hora
const TTL_MS = 30 * 60_000;
// Depois de uma leitura falhada, quanto tempo até tentar outra vez
const RETRY_MS = 5 * 60_000;

/** Os focos de incêndio das últimas 24 h em memória. */
@Injectable()
export class FiresService {
  private readonly logger = new Logger(FiresService.name);
  private cached: FiresResponse | null = null;
  private loading: Promise<FiresResponse | null> | null = null;
  private failedAt = 0;

  constructor(private readonly firms: FirmsRepository) {}

  async findFires(): Promise<FiresResponse> {
    const now = Date.now();
    const stale = !this.cached || now - this.cached.updatedAt >= TTL_MS;
    // Depois de uma falha descansa uns minutos: sem isso cada pedido voltava a esperar pela fonte em baixo
    if (stale && now - this.failedAt >= RETRY_MS)
      this.loading ??= this.load().finally(() => (this.loading = null));
    // Com uma leitura antiga responde já com ela (a nova vem em fundo); só a primeira espera
    if (this.cached) return this.cached;
    const response = this.loading ? await this.loading : null;
    if (!response)
      throw new ServiceUnavailableException(
        'O FIRMS da NASA não respondeu. Tenta outra vez daqui a pouco.',
      );
    return response;
  }

  private async load(): Promise<FiresResponse | null> {
    // O VIIRS primeiro; vazio ou em baixo, o MODIS
    for (const source of ['viirs', 'modis'] as const) {
      try {
        const response = parseFirmsCsv(
          await this.firms.last24h(source),
          source,
          Date.now(),
        );
        if (!response.fires.length) continue;
        this.cached = response;
        return response;
      } catch (error) {
        this.logger.warn((error as Error).message);
      }
    }
    this.failedAt = Date.now();
    return null;
  }
}
