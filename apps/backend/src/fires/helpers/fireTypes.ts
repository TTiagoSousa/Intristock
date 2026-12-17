/**
 * A resposta de `GET /fires`, compacta: cada foco `[lon, lat, frp (MW), minutos desde from, confiança, dia]`, com a
 * confiança 1 nominal e 2 alta (as baixas não vêm) e o dia 1 de dia e 0 de noite.
 */
export interface FiresResponse {
  updatedAt: number;
  // O satélite e o instrumento de onde vieram (VIIRS do NOAA-20 ou, sem ele, MODIS)
  source: 'viirs' | 'modis';
  // A passagem mais antiga (ms UTC); os minutos de cada foco contam daqui
  from: number;
  fires: number[][];
}
