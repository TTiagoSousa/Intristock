import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRetryAfterFailure } from './useRetryAfterFailure';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';

// O tipo de uma base: aérea, naval, quartel ou outra (radar, mísseis, postos…), pela ordem do backend
export const MILITARY_BASE_KINDS = ['air', 'naval', 'army', 'other'] as const;
export type Military_Base_Kind = (typeof MILITARY_BASE_KINDS)[number];

// Uma base militar do Wikidata, já na língua do ecrã
export interface Military_Base {
  id: number;
  lon: number;
  lat: number;
  kind: Military_Base_Kind;
  name: string;
  country: string;
  operator: string;
  // Operada por outro país (as dos EUA na Alemanha, no Japão…)
  foreign: boolean;
  // O endereço do artigo na Wikipédia (na língua do ecrã ou, sem ele, na outra)
  article: string;
}

// O que o backend manda (ver `MilitaryBasesResponse`): os textos numa tabela e cada base uma lista
interface Military_Bases_Response {
  loading: boolean;
  updatedAt: number | null;
  strings: string[];
  bases: number[][];
}

// Enquanto o backend lê o Wikidata pela primeira vez, pede-se outra vez de tanto em tanto
const RETRY_MS = 5000;

const decode = (response: Military_Bases_Response, language: string): Military_Base[] => {
  const { strings } = response;
  const text = (at: number) => (at < 0 ? '' : strings[at]);
  const pt = language === 'pt';
  // Na língua do ecrã ou, sem ela, na outra
  const pick = (ptAt: number, enAt: number) => (pt ? text(ptAt) || text(enAt) : text(enAt) || text(ptAt));
  return response.bases.map((row) => {
    const [
      id,
      lon,
      lat,
      kind,
      namePt,
      nameEn,
      countryPt,
      countryEn,
      operatorPt,
      operatorEn,
      foreign,
      ptArticle,
      enArticle,
    ] = row;
    const articleIn = (host: 'pt' | 'en', at: number) =>
      at < 0 ? '' : `https://${host}.wikipedia.org/wiki/${text(at)}`;
    return {
      id,
      lon,
      lat,
      kind: MILITARY_BASE_KINDS[kind] ?? 'other',
      name: pick(namePt, nameEn),
      country: pick(countryPt, countryEn),
      operator: pick(operatorPt, operatorEn),
      foreign: foreign === 1,
      article: pt
        ? articleIn('pt', ptArticle) || articleIn('en', enArticle)
        : articleIn('en', enArticle) || articleIn('pt', ptArticle),
    };
  });
};

/**
 * As bases militares do mundo (Wikidata, pelo backend), só quando `enabled`. A primeira leitura no servidor demora:
 * enquanto ele responde `loading`, volta-se a pedir de 5 em 5 s. Depois ficam (mudam uma vez por semana).
 */
export const useMilitaryBases = (enabled: boolean, language: string) => {
  const [response, setResponse] = useState<Military_Bases_Response | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const { data } = await http.get<Military_Bases_Response>(End_Points.Military_Bases_Endpoint());
      setFailed(false);
      setResponse(data);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  }, []);

  const ready = response !== null && !response.loading;
  const attempt = useRetryAfterFailure(enabled, failed && !ready);
  useEffect(() => {
    if (!enabled || ready) return;
    // Pede já da primeira vez e, enquanto o servidor ainda lê, outra vez de 5 em 5 s
    const timer = window.setTimeout(() => void load(), response ? RETRY_MS : 0);
    return () => window.clearTimeout(timer);
  }, [enabled, ready, response, load, attempt]);

  const bases = useMemo(() => (ready ? decode(response, language) : []), [ready, response, language]);

  return { bases, loading: enabled && !ready && !failed, failed: enabled && failed && !ready, reload: load };
};
