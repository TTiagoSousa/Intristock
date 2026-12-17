/**
 * As fontes das ameaças, pela ordem em que se localizam os IPs (os servidores de comando primeiro). Sem chave: o Feodo,
 * o C2IntelFeeds, o blocklist.de, o OpenPhish e o ransomware.live; com a chave grátis em Definições → APIs: o ThreatFox
 * e o URLhaus (a mesma do abuse.ch), o OTX e o Cloudflare Radar.
 */
export const THREAT_SOURCES = [
  'feodo',
  'c2intel',
  'threatfox',
  'urlhaus',
  'openphish',
  'blocklist',
  'otx',
  'ransomware',
  'cloudflare',
] as const;
export type ThreatSource = (typeof THREAT_SOURCES)[number];

// As que dão pontos com um IP (o ransomware.live dá vítimas por país; o Cloudflare, pares de países)
export type IpThreatSource = Exclude<ThreatSource, 'ransomware' | 'cloudflare'>;

/**
 * O que cada ponto é: `c2` um servidor de comando (de uma botnet ou de um Cobalt Strike), `malware` um sítio que
 * distribui malware, `phishing` uma página de phishing, `attacker` um IP apanhado a atacar (força bruta, scans, spam…)
 * e `intel` um indicador de um relatório de threat intelligence (OTX).
 */
export const THREAT_CATEGORIES = [
  'c2',
  'malware',
  'phishing',
  'attacker',
  'intel',
] as const;
export type ThreatCategory = (typeof THREAT_CATEGORIES)[number];

// Os serviços atacados que o blocklist.de separa (o rótulo de um `attacker` dele)
export const BLOCKLIST_SERVICES = [
  'ssh',
  'mail',
  'apache',
  'imap',
  'ftp',
  'sip',
  'bots',
  'bruteforcelogin',
] as const;

// Um indicador lido de uma fonte, antes de se saber onde fica
export interface RawThreat {
  source: IpThreatSource;
  category: ThreatCategory;
  // O IP ou o domínio
  host: string;
  port: number | null;
  // A família do malware (no OTX o nome do relatório, no blocklist.de o serviço, no OpenPhish nada)
  malware: string;
  firstSeen: number | null;
  // De 0 a 100 (a da fonte), nula se ela não a dá
  confidence: number | null;
  // O id na fonte, para a ligação (o IOC do ThreatFox, o pulse do OTX, a entrada do URLhaus)
  ref: string | null;
}

// Uma vítima publicada no sítio de um grupo de ransomware (ransomware.live)
export interface RansomwareVictim {
  // O país (alfa-2) da vítima
  country: string;
  group: string;
  victim: string;
  discovered: number | null;
  // O setor (o «activity» da fonte)
  sector: string;
}

// Um par origem → alvo dos ataques DDoS do Cloudflare Radar (a % do total, no último dia)
export interface AttackPair {
  layer: 3 | 7;
  origin: string;
  target: string;
  value: number;
}

// Onde fica um IP (ip-api.com)
export interface IpGeo {
  lon: number;
  lat: number;
  countryCode: string;
  city: string;
  as: string;
}

// O estado de cada fonte: sem chave guardada, a falhar, a ler ou com os dados
export type ThreatSourceStatus = 'ok' | 'unconfigured' | 'failed' | 'loading';

/**
 * A resposta de `GET /cyber-threats`, compacta, com os textos em `strings` (o índice; -1 = vazio):
 * - `threats`: `[lon, lat, categoria, fonte, malware, host, porta, visto (min UTC), confiança, país, cidade, AS, ref]`
 *   (a categoria e a fonte pelo índice nas listas acima; o país é o ISO numérico, o id do mapa);
 * - `victims`: `[país, grupo, vítima, descoberta (min UTC), setor]`;
 * - `attacks`: `[origem, alvo, camada (3 ou 7), % × 1000]` (os países em ISO numérico).
 */
export interface CyberThreatsResponse {
  updatedAt: number | null;
  // Quantos ainda não se sabe onde ficam (o mapa volta a pedir enquanto houver)
  pending: number;
  sources: Record<ThreatSource, { status: ThreatSourceStatus; count: number }>;
  strings: string[];
  threats: number[][];
  victims: number[][];
  attacks: number[][];
}
