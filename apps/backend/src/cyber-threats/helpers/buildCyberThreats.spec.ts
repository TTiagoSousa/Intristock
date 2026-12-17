import { buildCyberThreats } from './buildCyberThreats';
import { RawThreat } from './cyberThreatTypes';

const item = (host: string, port: number | null = null): RawThreat => ({
  source: 'feodo',
  category: 'c2',
  host,
  port,
  malware: 'Emotet',
  firstSeen: 120_000,
  confidence: null,
  ref: null,
});

describe('buildCyberThreats', () => {
  it('põe no sítio os localizados, conta os por localizar, tira os repetidos e junta vítimas e pares', () => {
    const empty = { status: 'unconfigured' as const, items: [] };
    const result = buildCyberThreats(
      {
        feodo: {
          status: 'ok',
          items: [
            item('1.1.1.1', 80),
            item('1.1.1.1', 80),
            item('2.2.2.2'),
            item('3.3.3.3'),
          ],
        },
        c2intel: empty,
        threatfox: empty,
        urlhaus: empty,
        openphish: empty,
        blocklist: empty,
        otx: empty,
      },
      {
        status: 'ok',
        items: [
          {
            country: 'DE',
            group: 'akira',
            victim: 'ACME',
            discovered: 60_000,
            sector: '',
          },
          {
            country: 'XX',
            group: 'akira',
            victim: 'Nada',
            discovered: null,
            sector: '',
          },
        ],
      },
      {
        status: 'ok',
        items: [{ layer: 7, origin: 'US', target: 'PT', value: 4.5 }],
      },
      (host) =>
        host === '1.1.1.1'
          ? {
              lon: -9.1234,
              lat: 38.7654,
              countryCode: 'PT',
              city: 'Lisboa',
              as: 'AS1 X',
            }
          : host === '2.2.2.2'
            ? undefined
            : null,
      1000,
    );
    expect(result.pending).toBe(1);
    expect(result.sources.feodo).toEqual({ status: 'ok', count: 1 });
    expect(result.sources.otx).toEqual({ status: 'unconfigured', count: 0 });
    expect(result.sources.ransomware).toEqual({ status: 'ok', count: 1 });
    expect(result.strings.slice(0, 5)).toEqual([
      'Emotet',
      '1.1.1.1',
      '620',
      'Lisboa',
      'AS1 X',
    ]);
    expect(result.threats).toEqual([
      [-9.123, 38.765, 0, 0, 0, 1, 80, 2, -1, 2, 3, 4, -1],
    ]);
    expect(result.victims).toEqual([[5, 6, 7, 1, -1]]);
    expect(result.strings[5]).toBe('276');
    expect(result.attacks).toEqual([[8, 2, 7, 4500]]);
    expect(result.strings[8]).toBe('840');
  });
});
