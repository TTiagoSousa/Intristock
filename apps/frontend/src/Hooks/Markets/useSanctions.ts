import { useEffect, useMemo, useState } from 'react';
import { useRetryAfterFailure } from './useRetryAfterFailure';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';

export const SANCTION_LEVELS = ['targeted', 'arms', 'sectoral'] as const;
// O peso das sanções num país: só pessoas e entidades, com embargo de armas, ou sobre a economia
export type Sanction_Level = (typeof SANCTION_LEVELS)[number];

// Um regime de sanções da UE ou da ONU sobre um país (do EU Sanctions Map)
export interface Sanction_Regime {
  id: number;
  // O país pelo id ISO numérico (o dos países do mapa) e o alfa-2
  country: string | null;
  countryCode: string;
  by: ('EU' | 'UN')[];
  // O nome oficial, em inglês
  title: string;
  categories: string[];
  level: Sanction_Level;
  measures: number;
  expiresAt: number | null;
  url: string;
}

// As sanções de um país: o peso (o do regime mais forte) e os regimes
export interface Country_Sanctions {
  level: Sanction_Level;
  regimes: Sanction_Regime[];
}

interface Sanctions_Response {
  updatedAt: number;
  regimes: Sanction_Regime[];
}

/** Os regimes de sanções por país (pelo backend), só quando `enabled`; pedem-se uma vez. */
export const useSanctions = (enabled: boolean) => {
  const [response, setResponse] = useState<Sanctions_Response | null>(null);
  const [failed, setFailed] = useState(false);
  const attempt = useRetryAfterFailure(enabled, failed && !response);

  useEffect(() => {
    if (!enabled || response) return;
    const controller = new AbortController();
    http
      .get<Sanctions_Response>(End_Points.Sanctions_Endpoint(), { signal: controller.signal })
      .then(({ data }) => {
        setFailed(false);
        setResponse(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [enabled, response, attempt]);

  // Por país (o id numérico), com o peso do regime mais forte
  const byCountry = useMemo(() => {
    const map = new Map<string, Country_Sanctions>();
    for (const regime of response?.regimes ?? []) {
      if (!regime.country) continue;
      const current = map.get(regime.country);
      if (!current) map.set(regime.country, { level: regime.level, regimes: [regime] });
      else {
        current.regimes.push(regime);
        if (SANCTION_LEVELS.indexOf(regime.level) > SANCTION_LEVELS.indexOf(current.level))
          current.level = regime.level;
      }
    }
    return map;
  }, [response]);

  return { byCountry, loading: enabled && !response && !failed, failed: enabled && failed };
};
