import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { qid, WikidataRepository } from './repositories/wikidata-repository';
import { buildMilitaryBases } from './helpers/buildMilitaryBases';
import { MilitaryBasesResponse } from './helpers/militaryBaseTypes';

// As bases mudam pouco: lê-se o Wikidata uma vez por semana
const TTL_MS = 7 * 24 * 60 * 60_000;
// Depois de uma leitura falhada, a seguinte só passado isto
const RETRY_MS = 10 * 60_000;

/**
 * As bases militares em memória. A primeira leitura demora (as bases, as classes e os nomes aos blocos, no Wikidata): o pedido não fica à
 * espera, responde `loading` e o ecrã pede outra vez. Com uma leitura antiga, responde-a enquanto lê a nova.
 */
@Injectable()
export class MilitaryBasesService {
  private readonly logger = new Logger(MilitaryBasesService.name);
  private cached: MilitaryBasesResponse | null = null;
  private loading: Promise<void> | null = null;
  private failedAt = 0;

  constructor(private readonly wikidata: WikidataRepository) {}

  findBases(): MilitaryBasesResponse {
    const stale =
      !this.cached || Date.now() - (this.cached.updatedAt ?? 0) > TTL_MS;
    if (stale && !this.loading && Date.now() - this.failedAt > RETRY_MS)
      this.loading = this.load()
        .catch((error: Error) => this.logger.error(error.message))
        .finally(() => (this.loading = null));
    if (this.cached) return this.cached;
    if (this.loading)
      return { loading: true, updatedAt: null, strings: [], bases: [] };
    throw new ServiceUnavailableException(
      'O Wikidata não respondeu. Tenta outra vez daqui a uns minutos.',
    );
  }

  private async load() {
    try {
      const [rows, classRoots] = await Promise.all([
        this.wikidata.bases(),
        this.wikidata.classRoots(),
      ]);
      const ids = new Set<string>();
      for (const row of rows) {
        ids.add(qid(row.base));
        if (row.country) ids.add(qid(row.country));
        if (row.operator) ids.add(qid(row.operator));
      }
      const labels = await this.wikidata.labels([...ids]);
      this.cached = buildMilitaryBases(rows, labels, classRoots, Date.now());
      this.failedAt = 0;
    } catch (error) {
      this.failedAt = Date.now();
      this.logger.warn(`Wikidata: ${(error as Error).message}`);
    }
  }
}
