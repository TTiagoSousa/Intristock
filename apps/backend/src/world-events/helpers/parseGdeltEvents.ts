import { WorldEvent } from './worldEventTypes';

// As colunas da tabela dos eventos do GDELT 2.0 (61, separadas por tab, sem cabeçalho)
const COL = {
  id: 0,
  actor1Name: 6,
  actor2Name: 16,
  eventCode: 26,
  rootCode: 28,
  quadClass: 29,
  goldstein: 30,
  mentions: 31,
  tone: 34,
  actor1Lat: 40,
  actor1Lon: 41,
  actor2Lat: 48,
  actor2Lon: 49,
  actionPlace: 52,
  actionCountry: 53,
  actionLat: 56,
  actionLon: 57,
  dateAdded: 59,
  url: 60,
} as const;
const COLUMNS = 61;

// YYYYMMDDHHMMSS (UTC) → ms
export function gdeltStampToMs(stamp: string): number {
  return Date.UTC(
    Number(stamp.slice(0, 4)),
    Number(stamp.slice(4, 6)) - 1,
    Number(stamp.slice(6, 8)),
    Number(stamp.slice(8, 10)),
    Number(stamp.slice(10, 12)),
    Number(stamp.slice(12, 14)),
  );
}

const coord = (lat: string, lon: string): [number, number] | null => {
  if (!lat || !lon) return null;
  const a = Number(lat);
  const b = Number(lon);
  return Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a) <= 90 &&
    Math.abs(b) <= 180
    ? [b, a]
    : null;
};

// O nome de um ator do GDELT vem em maiúsculas («UNITED STATES»): passa a «United States»
const actorName = (value: string) =>
  value
    .toLowerCase()
    .replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());

/**
 * Os eventos de um ficheiro do GDELT que têm onde aconteceram (os outros não vão para o mapa). Um mesmo artigo
 * dá vários eventos iguais no mesmo sítio: fica o de mais menções (`dedupeEvents`).
 */
export function parseGdeltEvents(csv: string): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (const line of csv.split('\n')) {
    const cols = line.split('\t');
    if (cols.length < COLUMNS) continue;
    const place = coord(cols[COL.actionLat], cols[COL.actionLon]);
    const quad = Number(cols[COL.quadClass]);
    if (!place || quad < 1 || quad > 4) continue;
    events.push({
      id: Number(cols[COL.id]),
      t: gdeltStampToMs(cols[COL.dateAdded]),
      lon: place[0],
      lat: place[1],
      place: cols[COL.actionPlace],
      country: cols[COL.actionCountry],
      root: cols[COL.rootCode],
      code: cols[COL.eventCode],
      quad: quad as WorldEvent['quad'],
      goldstein: Number(cols[COL.goldstein]) || 0,
      mentions: Number(cols[COL.mentions]) || 0,
      tone: Math.round((Number(cols[COL.tone]) || 0) * 100) / 100,
      actor1: actorName(cols[COL.actor1Name]),
      actor2: actorName(cols[COL.actor2Name]),
      from: coord(cols[COL.actor1Lat], cols[COL.actor1Lon]),
      to: coord(cols[COL.actor2Lat], cols[COL.actor2Lon]),
      url: cols[COL.url].trim(),
    });
  }
  return dedupeEvents(events);
}

/** Um evento por notícia, tipo e sítio (arredondado a ~1 km): o de mais menções. */
export function dedupeEvents(events: WorldEvent[]): WorldEvent[] {
  const best = new Map<string, WorldEvent>();
  for (const event of events) {
    const key = `${event.url}|${event.root}|${event.lat.toFixed(2)}|${event.lon.toFixed(2)}`;
    const current = best.get(key);
    if (!current || event.mentions > current.mentions) best.set(key, event);
  }
  return [...best.values()];
}
