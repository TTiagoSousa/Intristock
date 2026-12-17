import { isoNumeric } from 'src/common/geo/isoNumeric';
import {
  AttackPair,
  CyberThreatsResponse,
  IpGeo,
  IpThreatSource,
  RansomwareVictim,
  RawThreat,
  THREAT_CATEGORIES,
  THREAT_SOURCES,
  ThreatSourceStatus,
} from './cyberThreatTypes';

const round = (value: number) => Math.round(value * 1000) / 1000;
const minutes = (ms: number | null) => (ms ? Math.round(ms / 60_000) : -1);

type SourceState<T> = { status: ThreatSourceStatus; items: T[] };

/**
 * Tudo no formato compacto: os pontos só os que já se sabe onde ficam (`geoOf` dá o sítio pelo host; um domínio pelo
 * IP para que resolveu; undefined = ainda não se sabe), sem repetir o mesmo host e porta na mesma fonte; as vítimas e
 * os pares pelo país.
 */
export function buildCyberThreats(
  ipSources: Record<IpThreatSource, SourceState<RawThreat>>,
  ransomware: SourceState<RansomwareVictim>,
  cloudflare: SourceState<AttackPair>,
  geoOf: (host: string) => IpGeo | null | undefined,
  updatedAt: number | null,
): CyberThreatsResponse {
  const strings: string[] = [];
  const index = new Map<string, number>();
  const str = (value: string | null | undefined) => {
    if (!value) return -1;
    let at = index.get(value);
    if (at === undefined) {
      at = strings.length;
      strings.push(value);
      index.set(value, at);
    }
    return at;
  };

  const threats: number[][] = [];
  const pendingHosts = new Set<string>();
  const sources = {} as CyberThreatsResponse['sources'];
  for (const source of THREAT_SOURCES) {
    if (source === 'ransomware' || source === 'cloudflare') continue;
    const { status, items } = ipSources[source];
    const seen = new Set<string>();
    let count = 0;
    for (const item of items) {
      const key = `${item.host}:${item.port ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const geo = geoOf(item.host);
      if (geo === undefined) {
        pendingHosts.add(item.host);
        continue;
      }
      if (!geo) continue;
      count += 1;
      threats.push([
        round(geo.lon),
        round(geo.lat),
        THREAT_CATEGORIES.indexOf(item.category),
        THREAT_SOURCES.indexOf(source),
        str(item.malware),
        str(item.host),
        item.port ?? -1,
        minutes(item.firstSeen),
        item.confidence ?? -1,
        str(isoNumeric(geo.countryCode)),
        str(geo.city),
        str(geo.as),
        str(item.ref),
      ]);
    }
    sources[source] = { status, count };
  }

  const victims: number[][] = [];
  for (const victim of ransomware.items) {
    const country = isoNumeric(victim.country);
    if (!country) continue;
    victims.push([
      str(country),
      str(victim.group),
      str(victim.victim),
      minutes(victim.discovered),
      str(victim.sector),
    ]);
  }
  sources.ransomware = { status: ransomware.status, count: victims.length };

  const attacks: number[][] = [];
  for (const pair of cloudflare.items) {
    const origin = isoNumeric(pair.origin);
    const target = isoNumeric(pair.target);
    if (!origin || !target) continue;
    attacks.push([
      str(origin),
      str(target),
      pair.layer,
      Math.round(pair.value * 1000),
    ]);
  }
  sources.cloudflare = { status: cloudflare.status, count: attacks.length };

  return {
    updatedAt,
    pending: pendingHosts.size,
    sources,
    strings,
    threats,
    victims,
    attacks,
  };
}
