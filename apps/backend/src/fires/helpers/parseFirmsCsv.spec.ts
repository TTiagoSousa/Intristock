import { parseFirmsCsv } from './parseFirmsCsv';

describe('parseFirmsCsv', () => {
  it('passa os focos ao formato compacto e tira os de confiança baixa', () => {
    const csv = [
      'latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight',
      '38.76543,-9.12345,330,0.4,0.4,2026-12-14,0130,N20,nominal,2.0NRT,290,12.34,N',
      '10,20,330,0.4,0.4,2026-12-14,1405,N20,high,2.0NRT,290,150,D',
      '11,21,330,0.4,0.4,2026-12-14,1500,N20,low,2.0NRT,290,3,D',
      '',
    ].join('\n');
    const result = parseFirmsCsv(csv, 'viirs', 1000);
    expect(result.from).toBe(Date.parse('2026-12-14T01:30:00Z'));
    expect(result.fires).toEqual([
      [-9.123, 38.765, 12.3, 0, 1, 0],
      [20, 10, 150, 755, 2, 1],
    ]);
  });

  it('lê a confiança do MODIS (0 a 100)', () => {
    const csv = [
      'latitude,longitude,brightness,scan,track,acq_date,acq_time,satellite,confidence,version,bright_t31,frp,daynight',
      '1,2,300,1,1,2026-12-14,0005,A,85,6.1NRT,290,5,D',
      '1,2,300,1,1,2026-12-14,0005,A,20,6.1NRT,290,5,D',
    ].join('\n');
    expect(parseFirmsCsv(csv, 'modis', 1000).fires).toEqual([
      [2, 1, 5, 0, 2, 1],
    ]);
  });
});
