import { isIP } from 'node:net';
import {
  AttackPair,
  RansomwareVictim,
  RawThreat,
  ThreatCategory,
} from './cyberThreatTypes';

const text = (value: unknown, max = 120) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
const time = (value: unknown) => {
  if (typeof value !== 'string' || !value) return null;
  const ms = Date.parse(
    value.replace(' UTC', 'Z').replace(/^(\d{4}-\d\d-\d\d) /, '$1T'),
  );
  return Number.isFinite(ms) ? ms : null;
};
// Um id (texto ou número) como texto
const id = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : null;
const port = (value: unknown) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number < 65536
    ? number
    : null;
};
// O host de um URL ou de um «host:porta»
const hostOf = (value: string) => {
  try {
    return new URL(value).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return value;
  }
};
// Só IPs e nomes de domínio com cara de o ser (o resto não se localiza)
const validHost = (host: string) =>
  isIP(host) === 4 || /^(?=.{4,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/i.test(host);

/** O bloco de servidores de comando do Feodo Tracker (abuse.ch): Emotet, QakBot, Dridex… */
export function parseFeodo(json: unknown): RawThreat[] {
  if (!Array.isArray(json)) return [];
  return json
    .map((item: Record<string, unknown>): RawThreat | null => {
      const host = text(item.ip_address);
      if (isIP(host) !== 4) return null;
      return {
        source: 'feodo',
        category: 'c2',
        host,
        port: port(item.port),
        malware: text(item.malware),
        firstSeen: time(item.first_seen),
        confidence: null,
        ref: null,
      };
    })
    .filter((item): item is RawThreat => item !== null);
}

/** Os servidores de comando dos últimos 30 dias do C2IntelFeeds (`ip,ioc`, como «Possible Cobaltstrike C2 IP»). */
export function parseC2Intel(csv: string): RawThreat[] {
  const result: RawThreat[] = [];
  for (const line of csv.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [ip, ...rest] = line.split(',');
    const host = ip.trim();
    if (isIP(host) !== 4) continue;
    const malware = rest
      .join(',')
      .replace(/^Possible\s+/i, '')
      .replace(/\s+C2\s+IP$/i, '')
      .replace(/^Cobaltstrike$/i, 'Cobalt Strike')
      .trim();
    result.push({
      source: 'c2intel',
      category: 'c2',
      host,
      port: null,
      malware,
      firstSeen: null,
      confidence: null,
      ref: null,
    });
  }
  return result;
}

const THREATFOX_CATEGORY: Record<string, ThreatCategory> = {
  botnet_cc: 'c2',
  payload_delivery: 'malware',
  payload: 'malware',
};

/** Os IOCs do ThreatFox (abuse.ch) do último dia: só os de rede (IP:porta, domínio, URL). */
export function parseThreatFox(json: unknown): RawThreat[] {
  const data = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  const result: RawThreat[] = [];
  for (const item of data as Record<string, unknown>[]) {
    const ioc = text(item.ioc, 500);
    const type = text(item.ioc_type);
    let host = '';
    let iocPort: number | null = null;
    if (type === 'ip:port') {
      const at = ioc.lastIndexOf(':');
      host = ioc.slice(0, at);
      iocPort = port(ioc.slice(at + 1));
    } else if (type === 'domain') host = ioc.toLowerCase();
    else if (type === 'url') host = hostOf(ioc).toLowerCase();
    if (!validHost(host)) continue;
    result.push({
      source: 'threatfox',
      category: THREATFOX_CATEGORY[text(item.threat_type)] ?? 'malware',
      host,
      port: iocPort,
      malware: text(item.malware_printable),
      firstSeen: time(item.first_seen),
      confidence: Number.isFinite(Number(item.confidence_level))
        ? Number(item.confidence_level)
        : null,
      ref: id(item.id),
    });
  }
  return result;
}

const OTX_HOST_TYPES = new Set(['IPv4', 'domain', 'hostname']);

/**
 * Os indicadores de rede dos pulses do OTX (os relatórios a que a conta está subscrita): o «malware» é a família do
 * pulse ou, sem ela, o nome dele.
 */
export function parseOtxPulses(pulses: unknown[], max: number): RawThreat[] {
  const result: RawThreat[] = [];
  for (const pulse of pulses as Record<string, unknown>[]) {
    const families = Array.isArray(pulse.malware_families)
      ? (pulse.malware_families as unknown[])
          .map((family) =>
            typeof family === 'string'
              ? family
              : text((family as { display_name?: unknown })?.display_name),
          )
          .filter(Boolean)
      : [];
    const label = text(families[0] ?? pulse.name);
    const indicators = Array.isArray(pulse.indicators)
      ? (pulse.indicators as Record<string, unknown>[])
      : [];
    for (const indicator of indicators) {
      if (!OTX_HOST_TYPES.has(text(indicator.type))) continue;
      const host = text(indicator.indicator, 253).toLowerCase();
      if (!validHost(host)) continue;
      result.push({
        source: 'otx',
        category: 'intel',
        host,
        port: null,
        malware: label,
        firstSeen: time(indicator.created) ?? time(pulse.created),
        confidence: null,
        ref: id(pulse.id),
      });
      if (result.length >= max) return result;
    }
  }
  return result;
}

/** Uma lista do blocklist.de (um IP por linha), com o serviço atacado como rótulo; no máximo `max`, espalhados. */
export function parseBlocklist(
  text: string,
  service: string,
  max: number,
): RawThreat[] {
  const ips = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => isIP(line) === 4);
  // A lista vem por ordem de IP: tirar de passo em passo não deixa nenhuma zona de fora
  const step = Math.max(1, ips.length / max);
  const result: RawThreat[] = [];
  for (let at = 0; at < ips.length && result.length < max; at += step) {
    result.push({
      source: 'blocklist',
      category: 'attacker',
      host: ips[Math.floor(at)],
      port: null,
      malware: service,
      firstSeen: null,
      confidence: null,
      ref: null,
    });
  }
  return result;
}

/** O feed do OpenPhish (um URL por linha): o host de cada página de phishing. */
export function parseOpenPhish(text: string, max: number): RawThreat[] {
  const result: RawThreat[] = [];
  for (const line of text.split(/\r?\n/)) {
    const host = hostOf(line.trim()).toLowerCase();
    if (!line.trim() || !validHost(host)) continue;
    result.push({
      source: 'openphish',
      category: 'phishing',
      host,
      port: null,
      malware: '',
      firstSeen: null,
      confidence: null,
      ref: null,
    });
    if (result.length >= max) break;
  }
  return result;
}

/** Os URLs recentes do URLhaus (abuse.ch): o host de cada um, com a primeira etiqueta (a família) como rótulo. */
export function parseUrlhaus(json: unknown): RawThreat[] {
  const urls = (json as { urls?: unknown } | null)?.urls;
  if (!Array.isArray(urls)) return [];
  const result: RawThreat[] = [];
  for (const item of urls as Record<string, unknown>[]) {
    const host = (
      text(item.host, 253) || hostOf(text(item.url, 500))
    ).toLowerCase();
    if (!validHost(host)) continue;
    const tags = Array.isArray(item.tags)
      ? (item.tags as unknown[]).filter(
          (tag): tag is string => typeof tag === 'string',
        )
      : [];
    result.push({
      source: 'urlhaus',
      category: 'malware',
      host,
      port: null,
      malware: text(tags[0]),
      firstSeen: time(item.date_added),
      confidence: null,
      ref: id(item.id),
    });
  }
  return result;
}

/** As vítimas recentes do ransomware.live (só as com país). */
export function parseRansomwareVictims(json: unknown): RansomwareVictim[] {
  if (!Array.isArray(json)) return [];
  return (json as Record<string, unknown>[])
    .map((item): RansomwareVictim | null => {
      const country = text(item.country).toUpperCase();
      if (!/^[A-Z]{2}$/.test(country)) return null;
      return {
        country,
        group: text(item.group),
        victim: text(item.victim, 160),
        discovered: time(item.discovered) ?? time(item.attackdate),
        sector: text(item.activity) === 'Not Found' ? '' : text(item.activity),
      };
    })
    .filter((item): item is RansomwareVictim => item !== null);
}

/** Os pares origem → alvo do Cloudflare Radar (`result.top_0`). */
export function parseAttackPairs(json: unknown, layer: 3 | 7): AttackPair[] {
  const top = (json as { result?: { top_0?: unknown } } | null)?.result?.top_0;
  if (!Array.isArray(top)) return [];
  return (top as Record<string, unknown>[])
    .map((item): AttackPair | null => {
      const origin = text(item.originCountryAlpha2).toUpperCase();
      const target = text(item.targetCountryAlpha2).toUpperCase();
      const value = Number(item.value);
      if (
        !/^[A-Z]{2}$/.test(origin) ||
        !/^[A-Z]{2}$/.test(target) ||
        !Number.isFinite(value)
      )
        return null;
      return { layer, origin, target, value };
    })
    .filter((item): item is AttackPair => item !== null);
}
