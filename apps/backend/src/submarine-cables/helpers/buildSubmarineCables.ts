import {
  SubmarineCableDetail,
  SubmarineCablesResponse,
  TeleGeographyCable,
  TeleGeographyCableFeature,
  TeleGeographyLandingFeature,
} from './submarineCableTypes';

const round = (value: number) => Math.round(value * 1000) / 1000;
const HEX = /^#[0-9a-f]{6}$/i;
// Sem cor (ou uma que não se lê), o cinzento que a TeleGeography usa por omissão
const DEFAULT_COLOR = '#939597';

/**
 * Junta os cabos (vários troços do mesmo cabo vêm em features à parte, com o mesmo id) e os pontos de chegada na
 * resposta compacta. Os traçados sem pelo menos dois pontos saem.
 */
export function buildSubmarineCables(
  cables: TeleGeographyCableFeature[],
  landings: TeleGeographyLandingFeature[],
  updatedAt: number,
): SubmarineCablesResponse {
  const byId = new Map<string, SubmarineCablesResponse['cables'][number]>();
  for (const feature of cables) {
    const { id, name, color } = feature.properties;
    const lines = (
      feature.geometry.type === 'LineString'
        ? [feature.geometry.coordinates]
        : feature.geometry.coordinates
    ) as number[][][];
    const paths = lines
      .map((line) =>
        line.map(([lon, lat]) => [round(lon), round(lat)] as [number, number]),
      )
      .filter((line) => line.length >= 2);
    if (!paths.length) continue;
    const cable = byId.get(id);
    if (cable) cable[3].push(...paths);
    else
      byId.set(id, [
        id,
        name,
        color && HEX.test(color) ? color : DEFAULT_COLOR,
        paths,
      ]);
  }
  return {
    updatedAt,
    cables: [...byId.values()],
    landings: landings
      .filter((feature) => feature.geometry.type === 'Point')
      .map((feature) => [
        feature.properties.id,
        feature.properties.name,
        round(feature.geometry.coordinates[0]),
        round(feature.geometry.coordinates[1]),
      ]),
  };
}

/** A ficha de um cabo, com os nomes do IntriStock. */
export function toCableDetail(cable: TeleGeographyCable): SubmarineCableDetail {
  return {
    id: cable.id,
    name: cable.name,
    length: cable.length ?? null,
    owners: cable.owners ?? null,
    suppliers: cable.suppliers ?? null,
    rfsYear: cable.rfs_year ?? null,
    planned: cable.is_planned === true,
    url: cable.url ?? null,
    landingPoints: (cable.landing_points ?? []).map((point) => ({
      id: point.id,
      name: point.name,
      country: point.country ?? null,
    })),
  };
}
