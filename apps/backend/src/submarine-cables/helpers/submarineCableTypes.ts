/**
 * A resposta de `GET /submarine-cables`, compacta: cada cabo `[id, nome, cor (hex da TeleGeography), traçados]`, cada
 * traçado uma lista de `[lon, lat]` (3 casas), e cada ponto de chegada `[id, nome, lon, lat]`.
 */
export interface SubmarineCablesResponse {
  updatedAt: number;
  cables: [string, string, string, [number, number][][]][];
  landings: [string, string, number, number][];
}

/** A ficha de um cabo (pedida ao clicar nele). */
export interface SubmarineCableDetail {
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

// O que a TeleGeography devolve (só o que se usa)
export interface TeleGeographyCableFeature {
  properties: { id: string; name: string; color?: string };
  geometry: { type: string; coordinates: number[][][] | number[][] };
}

export interface TeleGeographyLandingFeature {
  properties: { id: string; name: string };
  geometry: { type: string; coordinates: number[] };
}

export interface TeleGeographyCable {
  id: string;
  name: string;
  length?: string | null;
  owners?: string | null;
  suppliers?: string | null;
  rfs_year?: number | null;
  is_planned?: boolean | null;
  url?: string | null;
  landing_points?: { id: string; name: string; country?: string | null }[];
}
