import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useAsyncRequest } from '../useAsyncRequest';
import { useVisibleInterval } from '../useVisibleInterval';

// 1 cooperação verbal, 2 cooperação material, 3 conflito verbal, 4 conflito material
export type World_Quad = 1 | 2 | 3 | 4;
export const WORLD_QUADS: World_Quad[] = [1, 2, 3, 4];

// As janelas que o mapa oferece (horas para trás desde o último quarto de hora do GDELT)
export const WORLD_EVENT_HOURS = [1, 6, 24] as const;
export type World_Event_Hours = (typeof WORLD_EVENT_HOURS)[number];

// Um acontecimento do GDELT: onde, o tipo CAMEO (a raiz 01–20), as menções, quem e a notícia
export interface World_Event {
  id: number;
  t: number;
  lat: number;
  lon: number;
  place: string;
  root: string;
  code: string;
  quad: World_Quad;
  goldstein: number;
  mentions: number;
  tone: number;
  actor1: string;
  actor2: string;
  from: [number, number] | null;
  to: [number, number] | null;
  url: string;
}

export interface World_Event_Window {
  from: number;
  total: number;
  byQuad: Record<World_Quad, number>;
}

export interface World_Events {
  updatedAt: number | null;
  windows: Record<World_Event_Hours, World_Event_Window>;
  // Todos os que vieram (das três janelas), pelos de mais menções primeiro
  events: World_Event[];
}

// O que o backend manda: cada evento numa lista e os textos numa tabela à parte (ver `WorldEventsResponse`)
interface World_Events_Response {
  updatedAt: number | null;
  windows: Record<World_Event_Hours, World_Event_Window>;
  strings: string[];
  events: (number | null)[][];
}

const decode = (response: World_Events_Response): World_Events => {
  const { strings, updatedAt } = response;
  const text = (at: number | null) => (at === null || at < 0 ? '' : strings[at]);
  const point = (lon: number | null, lat: number | null): [number, number] | null =>
    lon === null || lat === null ? null : [lon, lat];
  const events = response.events.map((row): World_Event => {
    const [id, ago, lat, lon, quad, root, code, mentions, goldstein, tone, place, actor1, actor2, url] = row;
    return {
      id: id as number,
      t: (updatedAt ?? 0) - (ago as number) * 60_000,
      lat: lat as number,
      lon: lon as number,
      quad: quad as World_Quad,
      root: String(root).padStart(2, '0'),
      code: text(code),
      mentions: mentions as number,
      goldstein: goldstein as number,
      tone: tone as number,
      place: text(place),
      actor1: text(actor1),
      actor2: text(actor2),
      url: text(url),
      from: point(row[14], row[15]),
      to: point(row[16], row[17]),
    };
  });
  events.sort((a, b) => b.mentions - a.mentions || b.t - a.t);
  return { updatedAt, windows: response.windows, events };
};

// O GDELT muda de 15 em 15 minutos
const REFRESH_MS = 15 * 60_000;

/**
 * Os acontecimentos das últimas 24 h (GDELT, pelo backend), com as janelas de 1 e 6 h dentro: mudar de janela não
 * volta a pedir. Outra vez de 15 em 15 min com a página à vista.
 */
export const useWorldEvents = () => {
  const [data, setData] = useState<World_Events | null>(null);
  const { loading, runLatest } = useAsyncRequest(true);

  const load = useCallback(async () => {
    const response = await runLatest((signal) =>
      http.get<World_Events_Response>(End_Points.World_Events_Endpoint(), { signal }),
    );
    if (response) setData(decode(response.data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // O primeiro pedido fora do render do efeito (o runLatest marca o «a carregar» logo)
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useVisibleInterval(() => void load(), REFRESH_MS);

  return { data, loading, reload: load };
};
