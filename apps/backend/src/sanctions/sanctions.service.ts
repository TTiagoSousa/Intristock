import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EuSanctionsRepository } from './repositories/eu-sanctions-repository';
import { buildSanctions } from './helpers/buildSanctions';
import { SanctionsResponse } from './helpers/sanctionTypes';

// As sanções mudam com os pacotes da UE: lê-se uma vez por dia
const TTL_MS = 24 * 60 * 60_000;
// Depois de uma leitura falhada, quanto tempo até tentar outra vez
const RETRY_MS = 5 * 60_000;

/** Os regimes de sanções por país em memória. */
@Injectable()
export class SanctionsService {
  private readonly logger = new Logger(SanctionsService.name);
  private cached: SanctionsResponse | null = null;
  private loading: Promise<SanctionsResponse | null> | null = null;
  private failedAt = 0;

  constructor(private readonly euSanctions: EuSanctionsRepository) {}

  async findSanctions(): Promise<SanctionsResponse> {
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
        'O EU Sanctions Map não respondeu. Tenta outra vez daqui a pouco.',
      );
    return response;
  }

  private async load(): Promise<SanctionsResponse | null> {
    try {
      this.cached = buildSanctions(
        await this.euSanctions.regimes(),
        Date.now(),
      );
      return this.cached;
    } catch (error) {
      this.logger.warn((error as Error).message);
      this.failedAt = Date.now();
      return null;
    }
  }
}
