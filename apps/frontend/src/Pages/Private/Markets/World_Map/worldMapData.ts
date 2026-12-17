import { geoArea, geoCentroid, geoContains } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countriesTopology from 'world-atlas/countries-50m.json';
import type { World_Event, World_Quad } from '../../../../Hooks/Markets/useWorldEvents';
import type { Military_Base } from '../../../../Hooks/Markets/useMilitaryBases';
import type { Cable_Landing, Submarine_Cable } from '../../../../Hooks/Markets/useSubmarineCables';
import type { Cyber_Threat } from '../../../../Hooks/Markets/useCyberThreats';

// Um país do mapa (Natural Earth 1:50m, do world-atlas): o id ISO numérico e o nome em inglês
export type Country_Feature = Feature<Geometry, { name: string }> & { id?: string | number };

const topology = countriesTopology as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;

export const COUNTRIES: Country_Feature[] = (
  feature(topology, topology.objects.countries) as FeatureCollection<Geometry, { name: string }>
).features as Country_Feature[];

// A Antártida dá a volta ao polo de propósito: não se desdobra
const ANTARCTICA = '010';

// Um anel que salta a linha das 180° (de 180 para −180) passa a seguir sem salto (até 190°, −190°…): com o salto, o
// deck.gl pintava a volta toda ao polo no globo e uma faixa de uma ponta à outra no plano
const unwrapRing = (ring: number[][]) => {
  let offset = 0;
  return ring.map(([lon, lat], index) => {
    if (index > 0) {
      const previous = ring[index - 1][0];
      if (lon - previous > 180) offset -= 360;
      else if (previous - lon > 180) offset += 360;
    }
    return [lon + offset, lat];
  });
};

const unwrapCountry = (country: Country_Feature): Country_Feature => {
  const geometry = country.geometry;
  if (String(country.id) === ANTARCTICA) return country;
  if (geometry.type === 'Polygon')
    return { ...country, geometry: { ...geometry, coordinates: geometry.coordinates.map(unwrapRing) } };
  if (geometry.type === 'MultiPolygon')
    return {
      ...country,
      geometry: { ...geometry, coordinates: geometry.coordinates.map((polygon) => polygon.map(unwrapRing)) },
    };
  return country;
};

/** Os países para desenhar (os mesmos, com os anéis que passam as 180° desdobrados). */
export const DRAW_COUNTRIES: Country_Feature[] = COUNTRIES.map(unwrapCountry);

/**
 * O ponto de cada país (pelo ISO numérico): o centro do maior pedaço dele, para a França não cair no mar entre as ilhas
 * e o continente. Serve às vítimas de ransomware e às pontas das linhas dos ataques.
 */
export const COUNTRY_CENTERS: Map<string, [number, number]> = new Map(
  COUNTRIES.filter((country) => country.id !== undefined).map((country) => {
    const geometry = country.geometry;
    let main: Feature<Geometry> = country;
    if (geometry.type === 'MultiPolygon') {
      const parts = geometry.coordinates.map((coordinates): Feature<Polygon> => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates },
      }));
      main = parts.reduce((best, part) => (geoArea(part) > geoArea(best) ? part : best));
    }
    return [String(country.id), geoCentroid(main) as [number, number]];
  }),
);

/** Um ponto à volta do centro do país, sempre o mesmo para o mesmo `seed` (as vítimas não ficam umas por cima das outras). */
export const nearCountryCenter = (country: string, seed: number): [number, number] | null => {
  const center = COUNTRY_CENTERS.get(country);
  if (!center) return null;
  const angle = (seed % 997) * 2.399963;
  const radius = 0.6 * Math.sqrt(seed % 40);
  return [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)];
};

export const countryName = (id: string) =>
  COUNTRIES.find((country) => String(country.id) === id)?.properties.name ?? id;

/** Os eventos que caem dentro de um país (pela forma dele, não pelo código do GDELT). */
export const eventsInCountry = (country: Country_Feature, events: World_Event[]) =>
  events.filter((event) => geoContains(country, [event.lon, event.lat]));

/** As bases que ficam dentro de um país (pela forma dele). */
export const basesInCountry = (country: Country_Feature, bases: Military_Base[]) =>
  bases.filter((base) => geoContains(country, [base.lon, base.lat]));

// A distância (em graus) até onde a ponta de um traçado conta como a chegar a um ponto
const LANDING_TOLERANCE = 0.05;

/** Os cabos que chegam a terra num ponto: os que têm a ponta de algum traçado nele. */
export const cablesAt = (cables: Submarine_Cable[], landing: Cable_Landing) => {
  const near = ([lon, lat]: [number, number]) =>
    Math.abs(lon - landing.lon) <= LANDING_TOLERANCE && Math.abs(lat - landing.lat) <= LANDING_TOLERANCE;
  return cables.filter((cable) => cable.paths.some((path) => near(path[0]) || near(path[path.length - 1])));
};

/** O país onde cai um ponto (para abrir o país de um evento). */
export const countryAt = (lon: number, lat: number) =>
  COUNTRIES.find((country) => geoContains(country, [lon, lat])) ?? null;

// As 20 raízes CAMEO (o tipo de ação) por tipo, como no livro de códigos do GDELT
export const QUAD_ROOTS: Record<World_Quad, string[]> = {
  1: ['01', '02', '03', '04', '05'],
  2: ['06', '07', '08'],
  3: ['09', '10', '11', '12', '13'],
  4: ['14', '15', '16', '17', '18', '19', '20'],
};

// O domínio de uma notícia, para mostrar de onde vem
export const sourceDomain = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

// Os sítios com mais eventos num conjunto (o nome do GDELT, «Cidade, Região, País»)
export const topPlaces = (events: World_Event[], limit = 5) => {
  const counts = new Map<string, number>();
  for (const event of events) counts.set(event.place, (counts.get(event.place) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
};

/** O nome de um ponto: a família (ou, no blocklist.de, o serviço atacado), senão a categoria. */
export const threatLabel = (threat: Cyber_Threat, t: (key: string) => string) =>
  threat.source === 'blocklist'
    ? t(`worldMap.threatService_${threat.malware}`)
    : threat.malware || t(`worldMap.threatCategory_${threat.category}`);
