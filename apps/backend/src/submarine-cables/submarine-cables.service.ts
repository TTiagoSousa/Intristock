import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { TeleGeographyRepository } from './repositories/telegeography-repository';
import {
  buildSubmarineCables,
  toCableDetail,
} from './helpers/buildSubmarineCables';
import {
  SubmarineCableDetail,
  SubmarineCablesResponse,
  TeleGeographyCable,
} from './helpers/submarineCableTypes';

// Os cabos mudam pouco: os traçados leem-se uma vez por semana e cada ficha guarda-se um dia
const TTL_MS = 7 * 24 * 60 * 60_000;
// Depois de uma leitura falhada, quanto tempo até tentar outra vez
const RETRY_MS = 5 * 60_000;
const DETAIL_TTL_MS = 24 * 60 * 60_000;
const MAX_DETAILS = 1000;
// O id de um cabo na TeleGeography (como `2africa` ou `sea-me-we-6`)
const CABLE_ID = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** Os cabos submarinos em memória: os traçados e os pontos de chegada, e as fichas à medida que se pedem. */
@Injectable()
export class SubmarineCablesService {
  private readonly logger = new Logger(SubmarineCablesService.name);
  private cached: SubmarineCablesResponse | null = null;
  private loading: Promise<SubmarineCablesResponse | null> | null = null;
  private failedAt = 0;
  private readonly details = new Map<
    string,
    { at: number; detail: SubmarineCableDetail }
  >();

  constructor(private readonly telegeography: TeleGeographyRepository) {}

  async findCables(): Promise<SubmarineCablesResponse> {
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
        'A TeleGeography não respondeu. Tenta outra vez daqui a pouco.',
      );
    return response;
  }

  async findCable(id: string): Promise<SubmarineCableDetail> {
    if (!CABLE_ID.test(id))
      throw new BadRequestException('Cabo submarino inválido.');
    const saved = this.details.get(id);
    if (saved && Date.now() - saved.at < DETAIL_TTL_MS) return saved.detail;
    let cable: TeleGeographyCable | null;
    try {
      cable = await this.telegeography.cable(id);
    } catch (error) {
      this.logger.warn((error as Error).message);
      if (saved) return saved.detail;
      throw new ServiceUnavailableException(
        'A TeleGeography não respondeu. Tenta outra vez daqui a pouco.',
      );
    }
    if (!cable) throw new NotFoundException('Cabo submarino não encontrado.');
    const detail = toCableDetail(cable);
    if (this.details.size >= MAX_DETAILS) this.details.clear();
    this.details.set(id, { at: Date.now(), detail });
    return detail;
  }

  private async load(): Promise<SubmarineCablesResponse | null> {
    try {
      const [cables, landings] = await Promise.all([
        this.telegeography.cables(),
        this.telegeography.landingPoints(),
      ]);
      this.cached = buildSubmarineCables(cables, landings, Date.now());
      return this.cached;
    } catch (error) {
      this.logger.warn(`TeleGeography: ${(error as Error).message}`);
      this.failedAt = Date.now();
      return null;
    }
  }
}
