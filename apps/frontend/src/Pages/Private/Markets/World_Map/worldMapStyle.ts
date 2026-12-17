import type { StyleSpecification } from 'maplibre-gl';
import { resolveColor } from '../../../../Components/Charts/resolveColor';
import type { World_Quad } from '../../../../Hooks/Markets/useWorldEvents';
import type { Military_Base_Kind } from '../../../../Hooks/Markets/useMilitaryBases';
import type { Sanction_Level } from '../../../../Hooks/Markets/useSanctions';
import type { Fire_Level } from '../../../../Hooks/Markets/useFires';
import type { Threat_Category } from '../../../../Hooks/Markets/useCyberThreats';

// Os tiles vetoriais do OpenFreeMap (OpenMapTiles, grátis e sem chave) e as letras deles
const TILES_URL = 'https://tiles.openfreemap.org/planet';
const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const FONT = ['Noto Sans Regular'];

export type Rgba = [number, number, number, number];

// rgb(…), rgba(…) ou #rrggbb (o que o resolveColor devolve) → [r, g, b, a] para o deck.gl
export function toRgba(css: string, alpha = 255): Rgba {
  const hex = css.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const value = parseInt(hex[1], 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255, alpha];
  }
  const parts = css.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  const a = parts.length > 3 ? Math.round(parts[3] * alpha) : alpha;
  return [parts[0], parts[1], parts[2], a];
}

// As cores do mapa, lidas dos tokens `world-map-*` (mudam com o tema)
export interface World_Map_Colors {
  space: string;
  land: string;
  water: string;
  border: string;
  borderState: string;
  label: string;
  labelHalo: string;
  atmosphere: string;
  quad: Record<World_Quad, Rgba>;
  heat: Rgba[];
  countryHover: Rgba;
  countrySelected: Rgba;
  countryOutline: Rgba;
  // Os símbolos das bases (o CSS tal como vem: entram num SVG)
  bases: Record<Military_Base_Kind, string>;
  baseGlyph: string;
  baseForeign: string;
  // A noite (o alfa é o do meio da noite)
  night: Rgba;
  // Os pontos de chegada dos cabos (o miolo e a borda)
  landing: Rgba;
  landingRing: Rgba;
  // Os países com sanções, mais carregados quanto mais pesadas
  sanction: Record<Sanction_Level, Rgba>;
  // Os focos de incêndio pela força
  fire: Record<Fire_Level, Rgba>;
  // As ameaças informáticas por categoria, com a borda que as separa do mapa
  threat: Record<Threat_Category, Rgba>;
  threatRing: Rgba;
  // As vítimas de ransomware (um anel) e as linhas dos ataques DDoS por camada
  ransomware: Rgba;
  ddos: Record<3 | 7, Rgba>;
}

export function readWorldMapColors(root: HTMLElement): World_Map_Colors {
  const token = (name: string) => resolveColor(root, `var(--world-map-${name})`);
  return {
    space: token('space'),
    land: token('land'),
    water: token('water'),
    border: token('border'),
    borderState: token('border-state'),
    label: token('label'),
    labelHalo: token('label-halo'),
    atmosphere: token('atmosphere'),
    quad: {
      1: toRgba(token('quad-1')),
      2: toRgba(token('quad-2')),
      3: toRgba(token('quad-3')),
      4: toRgba(token('quad-4')),
    },
    heat: [1, 2, 3, 4, 5, 6].map((step) => toRgba(token(`heat-${step}`))),
    countryHover: toRgba(token('country-hover'), 70),
    countrySelected: toRgba(token('country-selected'), 60),
    countryOutline: toRgba(token('country-selected')),
    bases: {
      air: token('base-air'),
      naval: token('base-naval'),
      army: token('base-army'),
      other: token('base-other'),
    },
    baseGlyph: token('base-glyph'),
    baseForeign: token('base-foreign'),
    night: toRgba(token('night')),
    landing: toRgba(token('cable-landing')),
    landingRing: toRgba(token('cable-landing-ring')),
    // Os mesmos alfas que a legenda das Camadas (`World_Map_Sanction_Swatch`)
    sanction: {
      targeted: toRgba(token('sanction'), 46),
      arms: toRgba(token('sanction'), 84),
      sectoral: toRgba(token('sanction'), 128),
    },
    fire: {
      weak: toRgba(token('fire-weak'), 200),
      medium: toRgba(token('fire-medium'), 220),
      strong: toRgba(token('fire-strong'), 240),
    },
    threat: {
      c2: toRgba(token('threat-c2'), 235),
      malware: toRgba(token('threat-malware'), 235),
      phishing: toRgba(token('threat-phishing'), 235),
      attacker: toRgba(token('threat-attacker'), 220),
      intel: toRgba(token('threat-intel'), 220),
    },
    threatRing: toRgba(token('threat-ring'), 200),
    ransomware: toRgba(token('threat-ransomware'), 230),
    ddos: { 3: toRgba(token('threat-ddos-3')), 7: toRgba(token('threat-ddos-7')) },
  };
}

/** O estilo do mapa de base (terra, água, fronteiras e nomes), todo com as cores dos tokens. */
export function buildWorldMapStyle(colors: World_Map_Colors, language: string, globe: boolean): StyleSpecification {
  const name = ['coalesce', ['get', `name:${language}`], ['get', 'name:latin'], ['get', 'name']];
  const labelPaint = { 'text-color': colors.label, 'text-halo-color': colors.labelHalo, 'text-halo-width': 1.2 };
  return {
    version: 8,
    projection: { type: globe ? 'globe' : 'mercator' },
    sky: {
      'sky-color': colors.space,
      'horizon-color': colors.atmosphere,
      'fog-color': colors.atmosphere,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
    },
    glyphs: GLYPHS_URL,
    sources: { base: { type: 'vector', url: TILES_URL, attribution: ATTRIBUTION } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': colors.land } },
      { id: 'water', type: 'fill', source: 'base', 'source-layer': 'water', paint: { 'fill-color': colors.water } },
      {
        id: 'border-state',
        type: 'line',
        source: 'base',
        'source-layer': 'boundary',
        minzoom: 3,
        filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': colors.borderState, 'line-width': 0.6, 'line-dasharray': [2, 2] },
      },
      {
        id: 'border-country',
        type: 'line',
        source: 'base',
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: {
          'line-color': colors.border,
          'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 5, 1.2, 10, 2],
        },
      },
      {
        id: 'label-city',
        type: 'symbol',
        source: 'base',
        'source-layer': 'place',
        minzoom: 4,
        filter: ['==', ['get', 'class'], 'city'],
        layout: { 'text-field': name, 'text-font': FONT, 'text-size': 11 },
        paint: labelPaint,
      },
      {
        id: 'label-country',
        type: 'symbol',
        source: 'base',
        'source-layer': 'place',
        maxzoom: 8,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': name,
          'text-font': FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 1, 10, 5, 14],
          'text-max-width': 8,
        },
        paint: labelPaint,
      },
    ],
  } as StyleSpecification;
}
