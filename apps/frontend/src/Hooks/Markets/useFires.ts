import { useCallback, useEffect, useMemo, useState } from 'react';
import { useVisibleInterval } from '../useVisibleInterval';
import { useRetryAfterFailure } from './useRetryAfterFailure';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';

// A força de um foco pela potência radiativa (FRP, em MW): os limites da legenda das Camadas
export const FIRE_LEVELS = ['weak', 'medium', 'strong'] as const;
export type Fire_Level = (typeof FIRE_LEVELS)[number];
export const FIRE_LEVEL_FROM: Record<Fire_Level, number> = { weak: 0, medium: 10, strong: 50 };

export const fireLevel = (frp: number): Fire_Level =>
  frp >= FIRE_LEVEL_FROM.strong ? 'strong' : frp >= FIRE_LEVEL_FROM.medium ? 'medium' : 'weak';

// Um foco de calor visto de satélite (NASA FIRMS) nas últimas 24 h
export interface Fire {
  id: number;
  lon: number;
  lat: number;
  frp: number;
  t: number;
  confidence: 'nominal' | 'high';
  day: boolean;
}

interface Fires_Response {
  updatedAt: number;
  source: 'viirs' | 'modis';
  from: number;
  fires: number[][];
}

const REFRESH_MS = 30 * 60_000;

/** Os focos de incêndio (pelo backend), só quando `enabled`; voltam a pedir-se de meia em meia hora. */
export const useFires = (enabled: boolean) => {
  const [response, setResponse] = useState<Fires_Response | null>(null);
  const [failed, setFailed] = useState(false);

  const attempt = useRetryAfterFailure(enabled, failed && !response);

  const load = useCallback((signal?: AbortSignal) => {
    http
      .get<Fires_Response>(End_Points.Fires_Endpoint(), { signal })
      .then(({ data }) => {
        setFailed(false);
        setResponse(data);
      })
      .catch(() => {
        if (!signal?.aborted) setFailed(true);
      });
  }, []);

  useEffect(() => {
    if (!enabled || response) return;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [enabled, response, load, attempt]);

  // As «últimas 24 h» andam: o servidor lê o FIRMS de meia em meia hora e a página acompanha
  useVisibleInterval(() => load(), enabled && response ? REFRESH_MS : null);

  const fires = useMemo(
    () =>
      (response?.fires ?? []).map(([lon, lat, frp, minutes, confidence, day], id): Fire => ({
        id,
        lon,
        lat,
        frp,
        t: response!.from + minutes * 60_000,
        confidence: confidence === 2 ? 'high' : 'nominal',
        day: day === 1,
      })),
    [response],
  );

  return {
    fires,
    source: response?.source ?? null,
    loading: enabled && !response && !failed,
    failed: enabled && failed && !response,
  };
};
