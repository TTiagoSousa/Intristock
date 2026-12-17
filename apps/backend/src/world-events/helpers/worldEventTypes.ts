// Um acontecimento do GDELT 2.0 (a tabela dos eventos, um ficheiro de 15 em 15 minutos), só com o que o mapa usa
export interface WorldEvent {
  // GLOBALEVENTID
  id: number;
  // Quando o GDELT o viu (DATEADDED, ms UTC)
  t: number;
  // Onde aconteceu (ActionGeo_Lat/Long), o nome do sítio e o país (FIPS 10-4, ActionGeo_CountryCode)
  lat: number;
  lon: number;
  place: string;
  country: string;
  // O tipo CAMEO: a raiz (01–20) e o código completo
  root: string;
  code: string;
  // 1 cooperação verbal, 2 cooperação material, 3 conflito verbal, 4 conflito material
  quad: 1 | 2 | 3 | 4;
  // O impacto teórico (−10 a +10), as menções nas notícias e o tom médio delas
  goldstein: number;
  mentions: number;
  tone: number;
  // Quem fez e a quem (os nomes do GDELT, podem vir vazios)
  actor1: string;
  actor2: string;
  // Onde está cada um (para os arcos), nulos quando o GDELT não sabe
  from: [number, number] | null;
  to: [number, number] | null;
  // A notícia de onde saiu
  url: string;
}

// As janelas que o mapa oferece (horas para trás desde o último quarto de hora do GDELT)
export const WORLD_EVENT_WINDOWS = [1, 6, 24] as const;
export type WorldEventWindow = (typeof WORLD_EVENT_WINDOWS)[number];

/**
 * O que a página recebe: as três janelas de uma vez. Cada evento é uma lista (para a resposta pesar metade):
 * [id, minutos antes do `updatedAt`, lat, lon, quad, raiz CAMEO, código*, menções, Goldstein, tom, sítio*, ator 1*,
 * ator 2*, notícia*, lon e lat do ator 1, lon e lat do ator 2]. Os * são posições em `strings` (−1 = vazio); as
 * coordenadas dos atores são nulas quando o GDELT não sabe.
 */
export interface WorldEventsResponse {
  // O último ficheiro lido (ms UTC)
  updatedAt: number | null;
  // Cada janela: o primeiro quarto de hora, quantos havia (antes do corte) e por tipo
  windows: Record<
    WorldEventWindow,
    { from: number; total: number; byQuad: Record<1 | 2 | 3 | 4, number> }
  >;
  strings: string[];
  events: (number | null)[][];
}
