import { FiresResponse } from './fireTypes';

const round = (value: number, places: number) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

// A confiança: o VIIRS escreve low/nominal/high (ou l/n/h), o MODIS um número de 0 a 100
const confidenceOf = (raw: string): 0 | 1 | 2 => {
  const value = raw.trim().toLowerCase();
  if (value === 'high' || value === 'h') return 2;
  if (value === 'nominal' || value === 'n') return 1;
  if (value === 'low' || value === 'l') return 0;
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return number >= 80 ? 2 : number >= 30 ? 1 : 0;
};

/**
 * Os focos de calor de um CSV do FIRMS (as últimas 24 h de um satélite) no formato compacto. Os de confiança baixa
 * ficam de fora; a hora vem em `acq_date` + `acq_time` (HHMM, UTC).
 */
export function parseFirmsCsv(
  csv: string,
  source: FiresResponse['source'],
  updatedAt: number,
): FiresResponse {
  const lines = csv.split(/\r?\n/).filter((line) => line.trim());
  const header = (lines.shift() ?? '').split(',');
  const column = (name: string) => header.indexOf(name);
  const at = {
    lat: column('latitude'),
    lon: column('longitude'),
    frp: column('frp'),
    date: column('acq_date'),
    time: column('acq_time'),
    confidence: column('confidence'),
    daynight: column('daynight'),
  };
  if (Object.values(at).some((index) => index < 0))
    throw new Error('FIRMS: CSV sem as colunas esperadas');

  const rows: {
    lon: number;
    lat: number;
    frp: number;
    t: number;
    confidence: number;
    day: number;
  }[] = [];
  for (const line of lines) {
    const cells = line.split(',');
    const confidence = confidenceOf(cells[at.confidence] ?? '');
    if (!confidence) continue;
    const lon = Number(cells[at.lon]);
    const lat = Number(cells[at.lat]);
    const frp = Number(cells[at.frp]);
    const time = (cells[at.time] ?? '').padStart(4, '0');
    const t = Date.parse(
      `${cells[at.date]}T${time.slice(0, 2)}:${time.slice(2, 4)}:00Z`,
    );
    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180 ||
      !Number.isFinite(t)
    )
      continue;
    rows.push({
      lon,
      lat,
      frp: Number.isFinite(frp) && frp > 0 ? frp : 0,
      t,
      confidence,
      day: (cells[at.daynight] ?? '').trim().toUpperCase() === 'D' ? 1 : 0,
    });
  }
  const from = rows.reduce((min, row) => Math.min(min, row.t), Infinity);
  return {
    updatedAt,
    source,
    from: Number.isFinite(from) ? from : updatedAt,
    fires: rows.map((row) => [
      round(row.lon, 3),
      round(row.lat, 3),
      round(row.frp, 1),
      Math.round((row.t - from) / 60_000),
      row.confidence,
      row.day,
    ]),
  };
}
