import {
  parseAttackPairs,
  parseBlocklist,
  parseOpenPhish,
  parseRansomwareVictims,
  parseUrlhaus,
  parseC2Intel,
  parseFeodo,
  parseOtxPulses,
  parseThreatFox,
} from './parseThreatFeeds';

describe('parseThreatFeeds', () => {
  it('lê o Feodo e o C2IntelFeeds', () => {
    expect(
      parseFeodo([
        {
          ip_address: '1.2.3.4',
          port: 8080,
          first_seen: '2026-12-14 10:00:00',
          malware: 'Emotet',
        },
        { ip_address: 'x', malware: 'Emotet' },
      ]),
    ).toEqual([
      {
        source: 'feodo',
        category: 'c2',
        host: '1.2.3.4',
        port: 8080,
        malware: 'Emotet',
        firstSeen: Date.parse('2026-12-14T10:00:00Z'),
        confidence: null,
        ref: null,
      },
    ]);
    expect(
      parseC2Intel(
        '#ip,ioc\n5.6.7.8,Possible Cobaltstrike C2 IP\nnope,Possible Sliver C2 IP\n',
      ),
    ).toMatchObject([{ host: '5.6.7.8', malware: 'Cobalt Strike' }]);
  });

  it('lê o ThreatFox: IP:porta, domínio e URL; os hashes ficam de fora', () => {
    const result = parseThreatFox({
      data: [
        {
          id: '123',
          ioc: '9.9.9.9:443',
          ioc_type: 'ip:port',
          threat_type: 'botnet_cc',
          malware_printable: 'Cobalt Strike',
          confidence_level: 100,
          first_seen: '2026-12-15 08:30:00 UTC',
        },
        {
          id: 124,
          ioc: 'https://Bad.Example.com/x.exe',
          ioc_type: 'url',
          threat_type: 'payload_delivery',
          malware_printable: 'AsyncRAT',
          confidence_level: 50,
        },
        {
          id: 125,
          ioc: 'abc',
          ioc_type: 'sha256_hash',
          threat_type: 'payload',
        },
      ],
    });
    expect(result).toEqual([
      {
        source: 'threatfox',
        category: 'c2',
        host: '9.9.9.9',
        port: 443,
        malware: 'Cobalt Strike',
        firstSeen: Date.parse('2026-12-15T08:30:00Z'),
        confidence: 100,
        ref: '123',
      },
      expect.objectContaining({
        category: 'malware',
        host: 'bad.example.com',
        port: null,
        ref: '124',
      }),
    ]);
    expect(parseThreatFox({ data: 'No result' })).toEqual([]);
  });

  it('lê os pulses do OTX (até ao máximo)', () => {
    const pulses = [
      {
        id: 'p1',
        name: 'Campanha X',
        malware_families: [{ display_name: 'Lazarus' }],
        indicators: [
          { indicator: '8.8.4.4', type: 'IPv4' },
          { indicator: 'evil.example.org', type: 'domain' },
          { indicator: 'abc', type: 'FileHash-SHA256' },
        ],
      },
      {
        id: 'p2',
        name: 'Outra',
        indicators: [{ indicator: '1.1.1.1', type: 'IPv4' }],
      },
    ];
    expect(parseOtxPulses(pulses, 10)).toMatchObject([
      { host: '8.8.4.4', malware: 'Lazarus', ref: 'p1', category: 'intel' },
      { host: 'evil.example.org', malware: 'Lazarus' },
      { host: '1.1.1.1', malware: 'Outra', ref: 'p2' },
    ]);
    expect(parseOtxPulses(pulses, 2)).toHaveLength(2);
  });
});

describe('parseThreatFeeds (fontes novas)', () => {
  it('tira do blocklist.de no máximo N IPs, espalhados, com o serviço', () => {
    const list = Array.from({ length: 10 }, (_, at) => `10.0.0.${at}`).join(
      '\n',
    );
    const result = parseBlocklist(`${list}\nlixo\n`, 'ssh', 5);
    expect(result.map((row) => row.host)).toEqual([
      '10.0.0.0',
      '10.0.0.2',
      '10.0.0.4',
      '10.0.0.6',
      '10.0.0.8',
    ]);
    expect(result[0]).toMatchObject({
      source: 'blocklist',
      category: 'attacker',
      malware: 'ssh',
    });
  });

  it('lê o OpenPhish, o URLhaus, o ransomware.live e os pares do Cloudflare', () => {
    expect(
      parseOpenPhish('https://Phish.Example.com/login\n\nnope\n', 10),
    ).toMatchObject([{ host: 'phish.example.com', category: 'phishing' }]);
    expect(
      parseUrlhaus({
        urls: [
          {
            id: 9,
            host: '5.5.5.5',
            url: 'http://5.5.5.5/a.sh',
            date_added: '2026-12-15 10:00:00 UTC',
            tags: ['mirai'],
          },
        ],
      }),
    ).toMatchObject([
      { host: '5.5.5.5', malware: 'mirai', ref: '9', category: 'malware' },
    ]);
    expect(
      parseRansomwareVictims([
        {
          country: 'pt',
          group: 'qilin',
          victim: 'X',
          discovered: '2026-12-15T05:57:19+00:00',
          activity: 'Not Found',
        },
        { country: '', group: 'akira', victim: 'Y' },
      ]),
    ).toEqual([
      {
        country: 'PT',
        group: 'qilin',
        victim: 'X',
        discovered: Date.parse('2026-12-15T05:57:19Z'),
        sector: '',
      },
    ]);
    expect(
      parseAttackPairs(
        {
          result: {
            top_0: [
              {
                originCountryAlpha2: 'US',
                targetCountryAlpha2: 'FR',
                value: '4.32',
              },
              { originCountryAlpha2: '' },
            ],
          },
        },
        3,
      ),
    ).toEqual([{ layer: 3, origin: 'US', target: 'FR', value: 4.32 }]);
  });
});
