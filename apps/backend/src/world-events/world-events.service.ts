import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GdeltRepository } from './repositories/gdelt-repository';
import { gdeltStampToMs } from './helpers/parseGdeltEvents';
import { summarizeWorldEvents } from './helpers/summarizeWorldEvents';
import { WorldEvent, WorldEventsResponse } from './helpers/worldEventTypes';

const QUARTER_MS = 15 * 60_000;
// O `lastupdate.txt` vê-se no máximo de tanto em tanto tempo (o GDELT só muda de 15 em 15 min)
const LATEST_TTL_MS = 3 * 60_000;
// Os quartos de hora que se guardam (24 h) e quantos se pedem ao mesmo tempo
export const MAX_HOURS = 24;
const CONCURRENCY = 6;
// Um quarto de hora que falhou (não o que não existe) tenta-se outra vez depois disto
const RETRY_MS = 5 * 60_000;

const toStamp = (ms: number) =>
  new Date(ms).toISOString().replace(/\D/g, '').slice(0, 14);

/**
 * Os acontecimentos do mundo (GDELT 2.0) em memória: cada quarto de hora lê-se uma vez e fica até sair das 24 h.
 * Pedidos ao mesmo tempo partilham a mesma ida ao GDELT; um pedido nunca espera mais do que a ida que falta.
 */
@Injectable()
export class WorldEventsService {
  private readonly logger = new Logger(WorldEventsService.name);
  private readonly files = new Map<string, WorldEvent[] | null>();
  private readonly failedAt = new Map<string, number>();
  private latest: { stamp: string; checkedAt: number } | null = null;
  private refreshing: Promise<void> | null = null;
  // A resposta já feita, enquanto o GDELT não muda (o último ficheiro e quantos estão lidos)
  private cached: { key: string; response: WorldEventsResponse } | null = null;

  constructor(private readonly gdelt: GdeltRepository) {}

  async findEvents(): Promise<WorldEventsResponse> {
    await this.refresh();
    if (!this.latest)
      throw new ServiceUnavailableException(
        'O GDELT não respondeu. Tenta outra vez daqui a pouco.',
      );
    const key = `${this.latest.stamp}:${this.files.size}`;
    if (this.cached?.key === key) return this.cached.response;
    const latestMs = gdeltStampToMs(this.latest.stamp);
    const files: { at: number; events: WorldEvent[] }[] = [];
    for (let index = 0; index < MAX_HOURS * 4; index += 1) {
      const at = latestMs - index * QUARTER_MS;
      const events = this.files.get(toStamp(at));
      if (events) files.push({ at, events });
    }
    const response = summarizeWorldEvents(files);
    this.cached = { key, response };
    return response;
  }

  private refresh(): Promise<void> {
    const fresh =
      this.latest && Date.now() - this.latest.checkedAt < LATEST_TTL_MS;
    if (fresh && !this.missing().length) return Promise.resolve();
    this.refreshing ??= this.load().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  private async load() {
    try {
      const stamp = await this.gdelt.latestStamp();
      this.latest = { stamp, checkedAt: Date.now() };
    } catch (error) {
      this.logger.warn(`GDELT: ${(error as Error).message}`);
      if (!this.latest) return;
      // Fica com o último que se viu até à próxima volta: sem isto, com o GDELT em baixo, cada pedido esperava
      this.latest = { ...this.latest, checkedAt: Date.now() };
    }
    const queue = this.missing();
    const worker = async () => {
      for (let stamp = queue.shift(); stamp; stamp = queue.shift()) {
        try {
          this.files.set(stamp, await this.gdelt.events(stamp));
          this.failedAt.delete(stamp);
        } catch (error) {
          this.failedAt.set(stamp, Date.now());
          this.logger.warn(`GDELT ${stamp}: ${(error as Error).message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    this.evict();
  }

  // Os quartos de hora das últimas 24 h que ainda não se leram (sem os que falharam há pouco)
  private missing(): string[] {
    if (!this.latest) return [];
    const latestMs = gdeltStampToMs(this.latest.stamp);
    const stamps: string[] = [];
    for (let index = 0; index < MAX_HOURS * 4; index += 1) {
      const stamp = toStamp(latestMs - index * QUARTER_MS);
      const failed = this.failedAt.get(stamp);
      if (!this.files.has(stamp) && (!failed || Date.now() - failed > RETRY_MS))
        stamps.push(stamp);
    }
    return stamps;
  }

  private evict() {
    if (!this.latest) return;
    const oldest = gdeltStampToMs(this.latest.stamp) - MAX_HOURS * 60 * 60_000;
    for (const stamp of this.files.keys())
      if (gdeltStampToMs(stamp) <= oldest) this.files.delete(stamp);
    for (const stamp of this.failedAt.keys())
      if (gdeltStampToMs(stamp) <= oldest) this.failedAt.delete(stamp);
  }
}
