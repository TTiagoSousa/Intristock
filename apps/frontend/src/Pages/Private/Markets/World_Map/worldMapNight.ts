import type { Rgba } from './worldMapStyle';

// A latitude máxima do Web Mercator: a imagem da noite cobre o mapa até aí (os polos ficam de fora, como no plano)
const MAX_LAT = 85.0511;
// O tamanho da imagem (quadrada, em Mercator); o MapLibre alisa-a ao esticar
const SIZE = 512;
const RAD = Math.PI / 180;
// A meio da noite fica esta parte do alfa da cor: a terra, as fronteiras e os nomes continuam a ler-se
const NIGHT_MAX = 0.35;

/** Os cantos da imagem para a fonte `image` do MapLibre: cima-esquerda, cima-direita, baixo-direita, baixo-esquerda. */
export const NIGHT_COORDINATES: [[number, number], [number, number], [number, number], [number, number]] = [
  [-180, MAX_LAT],
  [180, MAX_LAT],
  [180, -MAX_LAT],
  [-180, -MAX_LAT],
];

/**
 * O ponto onde o Sol está a pique num instante (a aproximação do Astronomical Almanac, ~0,01° de erro):
 * a declinação é a latitude e a longitude sai da ascensão reta menos o tempo sideral de Greenwich.
 */
export function subsolarPoint(ms: number): { lat: number; lon: number } {
  const days = (ms - Date.UTC(2000, 0, 1, 12)) / 86_400_000;
  const meanLongitude = 280.46 + 0.9856474 * days;
  const meanAnomaly = (357.528 + 0.9856003 * days) * RAD;
  const eclipticLongitude = (meanLongitude + 1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * RAD;
  const obliquity = (23.439 - 0.0000004 * days) * RAD;
  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude));
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude));
  const siderealDegrees = 280.46061837 + 360.98564736629 * days;
  const lon = ((((rightAscension / RAD - siderealDegrees) % 360) + 540) % 360) - 180;
  return { lat: declination / RAD, lon };
}

// Quanto escurece com o Sol a `elevation` graus: nada de dia, um degrau suave na linha do dia/noite e depois até
// ao máximo no fim do crepúsculo náutico (-12°)
const darkness = (elevation: number) => {
  if (elevation > 0.8) return 0;
  if (elevation > -0.8) return ((0.8 - elevation) / 1.6) * 0.4;
  return 0.4 + 0.6 * Math.min(1, (-0.8 - elevation) / 11.2);
};

/** A noite num instante: uma imagem em Mercator, na cor dada (o alfa dela é o máximo, a meio da noite). */
export function nightImageUrl(ms: number, color: Rgba): string {
  const sun = subsolarPoint(ms);
  const sinDec = Math.sin(sun.lat * RAD);
  const cosDec = Math.cos(sun.lat * RAD);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(SIZE, SIZE);
  const cosHour = new Float64Array(SIZE);
  for (let x = 0; x < SIZE; x += 1) cosHour[x] = Math.cos((((x + 0.5) / SIZE) * 360 - 180 - sun.lon) * RAD);
  const maxY = Math.log(Math.tan(Math.PI / 4 + (MAX_LAT * RAD) / 2));
  const [r, g, b, a] = color;
  for (let y = 0; y < SIZE; y += 1) {
    // A linha y em Mercator → a latitude
    const mercator = maxY - (2 * maxY * (y + 0.5)) / SIZE;
    const lat = 2 * Math.atan(Math.exp(mercator)) - Math.PI / 2;
    const sinLat = Math.sin(lat) * sinDec;
    const cosLat = Math.cos(lat) * cosDec;
    for (let x = 0; x < SIZE; x += 1) {
      const elevation = Math.asin(Math.max(-1, Math.min(1, sinLat + cosLat * cosHour[x]))) / RAD;
      const at = (y * SIZE + x) * 4;
      image.data[at] = r;
      image.data[at + 1] = g;
      image.data[at + 2] = b;
      image.data[at + 3] = Math.round(a * NIGHT_MAX * darkness(elevation));
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}
