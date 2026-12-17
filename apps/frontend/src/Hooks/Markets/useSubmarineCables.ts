import { useEffect, useMemo, useState } from 'react';
import { useRetryAfterFailure } from './useRetryAfterFailure';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';

// Um cabo submarino (TeleGeography): a cor dele no mapa da TeleGeography e os traçados, já com pontos de grau a grau
export interface Submarine_Cable {
  id: string;
  name: string;
  color: [number, number, number];
  paths: [number, number][][];
}

// Um sítio onde os cabos chegam a terra
export interface Cable_Landing {
  id: string;
  name: string;
  lon: number;
  lat: number;
}

// A ficha de um cabo (pedida ao abri-lo)
export interface Submarine_Cable_Detail {
  id: string;
  name: string;
  length: string | null;
  owners: string | null;
  suppliers: string | null;
  rfsYear: number | null;
  planned: boolean;
  url: string | null;
  landingPoints: { id: string; name: string; country: string | null }[];
}

interface Submarine_Cables_Response {
  updatedAt: number;
  cables: [string, string, string, [number, number][][]][];
  landings: [string, string, number, number][];
}

// Os troços longos partem-se em passos de no máximo 1°: no globo, uma linha reta entre pontos distantes cortava a
// terra por dentro. Um salto de mais de 180° (a linha das 180°) parte o traçado em dois.
const densify = (paths: [number, number][][]) => {
  const result: [number, number][][] = [];
  for (const path of paths) {
    let current: [number, number][] = [path[0]];
    for (let index = 1; index < path.length; index += 1) {
      const [lon0, lat0] = path[index - 1];
      const [lon1, lat1] = path[index];
      if (Math.abs(lon1 - lon0) > 180) {
        if (current.length > 1) result.push(current);
        current = [path[index]];
        continue;
      }
      const steps = Math.ceil(Math.max(Math.abs(lon1 - lon0), Math.abs(lat1 - lat0)));
      for (let step = 1; step < steps; step += 1)
        current.push([lon0 + ((lon1 - lon0) * step) / steps, lat0 + ((lat1 - lat0) * step) / steps]);
      current.push(path[index]);
    }
    if (current.length > 1) result.push(current);
  }
  return result;
};

const hexToRgb = (hex: string): [number, number, number] => {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

/** Os cabos submarinos e os pontos de chegada (pelo backend), só quando `enabled`; pedem-se uma vez. */
export const useSubmarineCables = (enabled: boolean) => {
  const [response, setResponse] = useState<Submarine_Cables_Response | null>(null);
  const [failed, setFailed] = useState(false);
  const attempt = useRetryAfterFailure(enabled, failed && !response);

  useEffect(() => {
    if (!enabled || response) return;
    const controller = new AbortController();
    http
      .get<Submarine_Cables_Response>(End_Points.Submarine_Cables_Endpoint(), { signal: controller.signal })
      .then(({ data }) => {
        setFailed(false);
        setResponse(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [enabled, response, attempt]);

  const data = useMemo(() => {
    if (!response) return { cables: [] as Submarine_Cable[], landings: [] as Cable_Landing[] };
    return {
      cables: response.cables.map(([id, name, color, paths]): Submarine_Cable => ({
        id,
        name,
        color: hexToRgb(color),
        paths: densify(paths),
      })),
      landings: response.landings.map(([id, name, lon, lat]): Cable_Landing => ({ id, name, lon, lat })),
    };
  }, [response]);

  return { ...data, loading: enabled && !response && !failed, failed: enabled && failed };
};

/** A ficha de um cabo, pedida quando o popup dele abre. */
export const useSubmarineCableDetail = (id: string) => {
  const [state, setState] = useState<{ id: string; detail: Submarine_Cable_Detail | null; failed: boolean }>({
    id: '',
    detail: null,
    failed: false,
  });

  useEffect(() => {
    const controller = new AbortController();
    http
      .get<Submarine_Cable_Detail>(End_Points.Submarine_Cable_Endpoint(id), { signal: controller.signal })
      .then(({ data }) => setState({ id, detail: data, failed: false }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ id, detail: null, failed: true });
      });
    return () => controller.abort();
  }, [id]);

  const current = state.id === id;
  return { detail: current ? state.detail : null, failed: current && state.failed };
};
