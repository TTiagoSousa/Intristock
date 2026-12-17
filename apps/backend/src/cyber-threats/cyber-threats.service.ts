import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { isIP } from 'node:net';
import { AppSettingService } from 'src/app-setting/app-setting.service';
import { ApiKind } from 'src/app-setting/helpers/apiProviders';
import { ThreatFeedsRepository } from './repositories/threat-feeds-repository';
import { GEO_BATCH, IpGeoRepository } from './repositories/ip-geo-repository';
import { buildCyberThreats } from './helpers/buildCyberThreats';
import {
  parseAttackPairs,
  parseBlocklist,
  parseC2Intel,
  parseFeodo,
  parseOpenPhish,
  parseOtxPulses,
  parseRansomwareVictims,
  parseThreatFox,
  parseUrlhaus,
} from './helpers/parseThreatFeeds';
import {
  AttackPair,
  BLOCKLIST_SERVICES,
  CyberThreatsResponse,
  IpGeo,
  IpThreatSource,
  RansomwareVictim,
  RawThreat,
  THREAT_SOURCES,
  ThreatSource,
  ThreatSourceStatus,
} from './helpers/cyberThreatTypes';

// De quanto em quanto tempo se lê cada fonte
const TTL_MS: Record<ThreatSource, number> = {
  feodo: 60 * 60_000,
  c2intel: 60 * 60_000,
  threatfox: 30 * 60_000,
  urlhaus: 30 * 60_000,
  openphish: 60 * 60_000,
  blocklist: 60 * 60_000,
  otx: 60 * 60_000,
  ransomware: 30 * 60_000,
  cloudflare: 60 * 60_000,
};
// Sem chave guardada, volta-se a ver daqui a um minuto (para apanhar a chave assim que o admin a grava)
const UNCONFIGURED_TTL_MS = 60_000;
// Uma fonte que falha tenta-se outra vez daqui a 10 min (a leitura antiga fica)
const FAILED_TTL_MS = 10 * 60_000;
// Os sítios dos IPs guardam-se uma semana (os que não se encontram, um dia); no máximo estes
const GEO_TTL_MS = 7 * 24 * 60 * 60_000;
const GEO_MISS_TTL_MS = 24 * 60 * 60_000;
const MAX_GEO = 60_000;
// Os domínios resolvem-se uns quantos de cada vez
const DNS_CONCURRENCY = 16;
const MAX_OTX_INDICATORS = 3000;
// Do blocklist.de, no máximo estes IPs de cada serviço (são dezenas de milhares: localizá-los todos levava horas)
const BLOCKLIST_PER_SERVICE = 400;
const MAX_OPENPHISH = 300;
// A API de cada fonte com chave (em Definições → APIs)
const API_KIND: Record<
  'threatfox' | 'urlhaus' | 'otx' | 'cloudflare',
  ApiKind
> = {
  threatfox: 'abusech',
  urlhaus: 'abusech',
  otx: 'otx',
  cloudflare: 'cloudflare',
};

interface SourceState<T = RawThreat> {
  status: ThreatSourceStatus;
  items: T[];
  at: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * As ameaças informáticas em memória (como o World Monitor): os servidores de comando, os sítios que distribuem
 * malware, os IPs que atacam e os indicadores do OTX, cada um no sítio do IP. Lê as fontes em fundo e localiza os IPs
 * aos lotes; a rota responde logo com o que já há.
 */
// Quanto tempo uma volta pode passar a localizar IPs e quantos lotes vazios seguidos aguenta
const LOCATE_MAX_MS = 15 * 60_000;
const MAX_EMPTY_BATCHES = 3;

@Injectable()
export class CyberThreatsService {
  private readonly logger = new Logger(CyberThreatsService.name);
  private readonly sources = Object.fromEntries(
    THREAT_SOURCES.map((source): [ThreatSource, SourceState<unknown>] => [
      source,
      { status: 'loading', items: [], at: 0 },
    ]),
  ) as unknown as Record<IpThreatSource, SourceState> & {
    ransomware: SourceState<RansomwareVictim>;
    cloudflare: SourceState<AttackPair>;
  };
  // O sítio de cada host (um domínio aponta para o do IP dele); nulo = não se encontrou
  private readonly geo = new Map<string, { geo: IpGeo | null; at: number }>();
  private readonly resolved = new Map<
    string,
    { ip: string | null; at: number }
  >();
  private refreshing: Promise<void> | null = null;
  private updatedAt: number | null = null;
  private cache: { version: number; response: CyberThreatsResponse } | null =
    null;
  private version = 0;

  constructor(
    private readonly feeds: ThreatFeedsRepository,
    private readonly ipGeo: IpGeoRepository,
    private readonly appSetting: AppSettingService,
  ) {}

  findThreats(): CyberThreatsResponse {
    if (!this.refreshing && THREAT_SOURCES.some((source) => this.due(source)))
      this.refreshing = this.refresh()
        .catch((error: Error) => this.logger.error(error.message))
        .finally(() => (this.refreshing = null));
    if (this.cache?.version !== this.version)
      this.cache = {
        version: this.version,
        response: buildCyberThreats(
          this.sources,
          this.sources.ransomware,
          this.sources.cloudflare,
          (host) => this.geoOf(host),
          this.updatedAt,
        ),
      };
    return this.cache.response;
  }

  private due(source: ThreatSource) {
    const state = this.sources[source];
    const ttl =
      state.status === 'unconfigured'
        ? UNCONFIGURED_TTL_MS
        : state.status === 'failed'
          ? FAILED_TTL_MS
          : TTL_MS[source];
    return Date.now() - state.at >= ttl;
  }

  // O sítio de um host: undefined = ainda não se sabe
  private geoOf(host: string): IpGeo | null | undefined {
    const ip = isIP(host) ? host : this.resolved.get(host)?.ip;
    if (ip === undefined) return undefined;
    if (ip === null) return null;
    return this.geo.get(ip)?.geo;
  }

  private async refresh() {
    for (const source of THREAT_SOURCES) {
      if (!this.due(source)) continue;
      const state = this.sources[source] as SourceState<unknown>;
      try {
        state.items = await this.read(source);
        state.status = 'ok';
        this.updatedAt = Date.now();
      } catch (error) {
        if (error instanceof BadRequestException) {
          state.status = 'unconfigured';
          state.items = [];
        } else {
          state.status = 'failed';
          this.logger.warn(`${source}: ${(error as Error).message}`);
        }
      }
      state.at = Date.now();
      this.version += 1;
    }
    await this.locate();
  }

  private async read(source: ThreatSource): Promise<unknown[]> {
    switch (source) {
      case 'feodo':
        return parseFeodo(await this.feeds.feodo());
      case 'c2intel':
        return parseC2Intel(await this.feeds.c2intel());
      case 'openphish':
        return parseOpenPhish(await this.feeds.openphish(), MAX_OPENPHISH);
      case 'ransomware':
        return parseRansomwareVictims(await this.feeds.ransomware());
      case 'blocklist': {
        // Um serviço que falha não estraga os outros
        const lists = await Promise.allSettled(
          BLOCKLIST_SERVICES.map(async (service) =>
            parseBlocklist(
              await this.feeds.blocklist(service),
              service,
              BLOCKLIST_PER_SERVICE,
            ),
          ),
        );
        const items = lists.flatMap((list) =>
          list.status === 'fulfilled' ? list.value : [],
        );
        if (!items.length) throw new Error('blocklist.de: sem listas');
        return items;
      }
    }
    // Sem chave guardada, o apiConfig dá um BadRequest: a fonte fica «por configurar»
    const kind = API_KIND[source];
    const { url, key } = await this.appSetting.apiConfig(kind);
    switch (source) {
      case 'threatfox':
        return parseThreatFox(await this.feeds.threatfox(url, key));
      case 'urlhaus':
        return parseUrlhaus(await this.feeds.urlhaus(key));
      case 'otx':
        return parseOtxPulses(
          await this.feeds.otxPulses(url, key),
          MAX_OTX_INDICATORS,
        );
      case 'cloudflare': {
        const [layer3, layer7] = await Promise.all([
          this.feeds.attackPairs(url, key, 3),
          this.feeds.attackPairs(url, key, 7),
        ]);
        return [...parseAttackPairs(layer3, 3), ...parseAttackPairs(layer7, 7)];
      }
    }
  }

  // Resolve os domínios e localiza os IPs que faltam, aos lotes e dentro do limite do ip-api
  private async locate() {
    const now = Date.now();
    const hosts = new Set(
      THREAT_SOURCES.flatMap((source) =>
        source === 'ransomware' || source === 'cloudflare'
          ? []
          : this.sources[source].items.map((item) => item.host),
      ),
    );
    const domains = [...hosts].filter((host) => {
      if (isIP(host)) return false;
      const saved = this.resolved.get(host);
      return !saved || now - saved.at > GEO_TTL_MS;
    });
    for (let start = 0; start < domains.length; start += DNS_CONCURRENCY) {
      await Promise.all(
        domains.slice(start, start + DNS_CONCURRENCY).map(async (domain) => {
          this.resolved.set(domain, {
            ip: await this.ipGeo.resolve(domain),
            at: Date.now(),
          });
        }),
      );
    }
    if (domains.length) this.version += 1;

    const missing = [
      ...new Set(
        [...hosts]
          .map((host) => (isIP(host) ? host : this.resolved.get(host)?.ip))
          .filter((ip): ip is string => Boolean(ip)),
      ),
    ].filter((ip) => {
      const saved = this.geo.get(ip);
      return (
        !saved || now - saved.at > (saved.geo ? GEO_TTL_MS : GEO_MISS_TTL_MS)
      );
    });
    // Um ip-api que recusa sempre (ou um IP do servidor bloqueado) não pode prender a volta para sempre: as outras
    // fontes só se leem quando ela acaba. Desiste ao fim de 3 lotes vazios seguidos ou de 15 min; a próxima continua
    const deadline = Date.now() + LOCATE_MAX_MS;
    let emptyInARow = 0;
    for (let start = 0; start < missing.length; start += GEO_BATCH) {
      if (Date.now() > deadline) break;
      const batch = missing.slice(start, start + GEO_BATCH);
      let result: Awaited<ReturnType<IpGeoRepository['batch']>>;
      try {
        result = await this.ipGeo.batch(batch);
      } catch (error) {
        this.logger.warn((error as Error).message);
        return;
      }
      for (const [ip, geo] of result.geos)
        this.geo.set(ip, { geo, at: Date.now() });
      if (!result.geos.size) {
        if (++emptyInARow >= MAX_EMPTY_BATCHES) break;
        start -= GEO_BATCH;
      } else emptyInARow = 0;
      this.version += 1;
      // A janela acabou: espera que recomece; um lote vazio com a janela aberta espera um pouco antes de repetir
      if (result.remaining <= 0) await sleep((result.resetSeconds + 1) * 1000);
      else if (!result.geos.size) await sleep(5_000);
    }
    this.trimCaches();
  }

  private trimCaches() {
    for (const map of [this.geo, this.resolved] as Map<
      string,
      { at: number }
    >[]) {
      if (map.size <= MAX_GEO) continue;
      const oldest = [...map.entries()].sort((a, b) => a[1].at - b[1].at);
      for (const [key] of oldest.slice(0, map.size - MAX_GEO)) map.delete(key);
    }
  }
}
