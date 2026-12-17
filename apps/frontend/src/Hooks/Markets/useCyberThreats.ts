import { useCallback, useEffect, useMemo, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useVisibleInterval } from '../useVisibleInterval';
import { useRetryAfterFailure } from './useRetryAfterFailure';

// O que cada ponto é (a ordem é a do backend): servidor de comando, malware, phishing, IP que ataca, threat intelligence
export const THREAT_CATEGORIES = ['c2', 'malware', 'phishing', 'attacker', 'intel'] as const;
export type Threat_Category = (typeof THREAT_CATEGORIES)[number];

// O que se liga e desliga nas Camadas: as categorias dos pontos, as vítimas de ransomware e os ataques DDoS (as linhas)
export const THREAT_LAYERS = [...THREAT_CATEGORIES, 'ransomware', 'ddos'] as const;
export type Threat_Layer = (typeof THREAT_LAYERS)[number];

// De onde vem (a ordem é a do backend; as sem chave e as com a chave em Definições → APIs)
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
// As que precisam de chave (o «Sem chave» das Camadas)
export const KEYED_THREAT_SOURCES: Threat_Source[] = ['threatfox', 'urlhaus', 'otx', 'cloudflare'];
export type Threat_Source = (typeof THREAT_SOURCES)[number];
export type Threat_Source_Status = 'ok' | 'unconfigured' | 'failed' | 'loading';

export interface Cyber_Threat {
  id: number;
  lon: number;
  lat: number;
  category: Threat_Category;
  source: Threat_Source;
  malware: string;
  host: string;
  port: number | null;
  // Visto pela primeira vez (ms), se a fonte o diz
  firstSeen: number | null;
  confidence: number | null;
  // O ISO numérico do país (o id do mapa)
  country: string;
  city: string;
  as: string;
  ref: string;
}

// Uma vítima publicada por um grupo de ransomware (fica no país dela)
// Um número do texto (FNV-1a), sempre o mesmo para o mesmo texto
const hashText = (value: string) => {
  let hash = 0x811c9dc5;
  for (let at = 0; at < value.length; at++) hash = Math.imul(hash ^ value.charCodeAt(at), 0x01000193);
  return hash >>> 0;
};

export interface Ransomware_Victim {
  id: number;
  // A semente do sítio à volta do centro do país: do grupo e do nome, para o ponto não saltar a cada atualização
  seed: number;
  // O ISO numérico do país (o id do mapa)
  country: string;
  group: string;
  victim: string;
  discovered: number | null;
  sector: string;
}

// Um par origem → alvo dos ataques DDoS (Cloudflare Radar, último dia), a % do total da camada
export interface Attack_Pair {
  id: number;
  origin: string;
  target: string;
  layer: 3 | 7;
  value: number;
}

interface Cyber_Threats_Response {
  updatedAt: number | null;
  pending: number;
  sources: Record<Threat_Source, { status: Threat_Source_Status; count: number }>;
  strings: string[];
  threats: number[][];
  victims: number[][];
  attacks: number[][];
}

// Enquanto o backend localiza os IPs, volta-se a pedir depressa; depois, de 10 em 10 min
const FAST_MS = 10_000;
const SLOW_MS = 10 * 60_000;

/** As ameaças informáticas (pelo backend), só quando `enabled`. */
export const useCyberThreats = (enabled: boolean) => {
  const [response, setResponse] = useState<Cyber_Threats_Response | null>(null);
  const [failed, setFailed] = useState(false);

  const attempt = useRetryAfterFailure(enabled, failed && !response);
  const load = useCallback((signal?: AbortSignal) => {
    http
      .get<Cyber_Threats_Response>(End_Points.Cyber_Threats_Endpoint(), { signal })
      .then(({ data }) => {
        setFailed(false);
        setResponse(data);
      })
      .catch(() => {
        if (!signal?.aborted) setFailed(true);
      });
  }, []);

  // A primeira leitura; as seguintes vão pelo intervalo
  useEffect(() => {
    if (!enabled || response) return;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [enabled, response, load, attempt]);

  const busy =
    response !== null &&
    (response.pending > 0 || Object.values(response.sources).some((source) => source.status === 'loading'));
  useVisibleInterval(() => load(), enabled && response ? (busy ? FAST_MS : SLOW_MS) : null);

  const decoded = useMemo(() => {
    if (!response) return { threats: [], victims: [], attacks: [] };
    const text = (index: number) => (index >= 0 ? (response.strings[index] ?? '') : '');
    const victims = (response.victims ?? []).map(
      ([country, group, victim, discovered, sector], id): Ransomware_Victim => ({
        id,
        seed: hashText(`${text(group)}\u0000${text(victim)}`),
        country: text(country),
        group: text(group),
        victim: text(victim),
        discovered: discovered >= 0 ? discovered * 60_000 : null,
        sector: text(sector),
      }),
    );
    const attacks = (response.attacks ?? []).map(([origin, target, layer, value], id): Attack_Pair => ({
      id,
      origin: text(origin),
      target: text(target),
      layer: layer === 3 ? 3 : 7,
      value: value / 1000,
    }));
    const threats = response.threats.map(
      (
        [lon, lat, category, source, malware, host, port, seen, confidence, country, city, as, ref],
        id,
      ): Cyber_Threat => ({
        id,
        lon,
        lat,
        category: THREAT_CATEGORIES[category] ?? 'intel',
        source: THREAT_SOURCES[source] ?? 'feodo',
        malware: text(malware),
        host: text(host),
        port: port >= 0 ? port : null,
        firstSeen: seen >= 0 ? seen * 60_000 : null,
        confidence: confidence >= 0 ? confidence : null,
        country: text(country),
        city: text(city),
        as: text(as),
        ref: text(ref),
      }),
    );
    return { threats, victims, attacks };
  }, [response]);

  return {
    threats: decoded.threats,
    victims: decoded.victims,
    attacks: decoded.attacks,
    sources: response?.sources ?? null,
    pending: response?.pending ?? 0,
    loading: enabled && !response && !failed,
    failed: enabled && failed && !response,
  };
};
