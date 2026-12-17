import { deflateRawSync } from 'node:zlib';
import { gdeltStampToMs, parseGdeltEvents } from './parseGdeltEvents';
import { summarizeWorldEvents } from './summarizeWorldEvents';
import { unzipSingle } from './unzipSingle';

// Uma linha da tabela dos eventos com 61 colunas, com os campos que o mapa lê
const row = (values: Record<number, string>) =>
  Array.from({ length: 61 }, (_, index) => values[index] ?? '').join('\t');

const base = {
  0: '1337996600',
  6: 'CHILEAN',
  16: 'UNITED STATES',
  26: '050',
  28: '05',
  29: '1',
  30: '3.5',
  31: '4',
  34: '-3.64077669902913',
  40: '-30.1667',
  41: '-70.9667',
  52: 'Shanghai, Shanghai, China',
  53: 'CH',
  56: '31.2222',
  57: '121.458',
  59: '20261214183000',
  60: 'https://example.com/news',
};

// Um zip com um só ficheiro, como os do GDELT
function zipOf(name: string, content: Buffer) {
  const data = deflateRawSync(content);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const centralOffset = local.length + name.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([
    local,
    Buffer.from(name),
    data,
    central,
    Buffer.from(name),
    end,
  ]);
}

describe('parseGdeltEvents', () => {
  it('lê o sítio, o tipo, as menções, os atores e a notícia', () => {
    const [event] = parseGdeltEvents(row(base));
    expect(event).toMatchObject({
      id: 1337996600,
      t: gdeltStampToMs('20261214183000'),
      lat: 31.2222,
      lon: 121.458,
      place: 'Shanghai, Shanghai, China',
      country: 'CH',
      root: '05',
      code: '050',
      quad: 1,
      goldstein: 3.5,
      mentions: 4,
      tone: -3.64,
      actor1: 'Chilean',
      actor2: 'United States',
      from: [-70.9667, -30.1667],
      to: null,
      url: 'https://example.com/news',
    });
  });

  it('deixa de fora os sem sítio e as linhas partidas', () => {
    const csv = [
      row({ ...base, 56: '', 57: '' }),
      'a\tb',
      row({ ...base, 29: '0' }),
    ].join('\n');
    expect(parseGdeltEvents(csv)).toEqual([]);
  });

  it('um evento por notícia, tipo e sítio: o de mais menções', () => {
    const csv = [
      row(base),
      row({ ...base, 0: '2', 31: '9' }),
      row({ ...base, 0: '3', 28: '14' }),
    ].join('\n');
    const events = parseGdeltEvents(csv);
    expect(events).toHaveLength(2);
    expect(events.find((event) => event.root === '05')?.mentions).toBe(9);
  });
});

describe('unzipSingle', () => {
  it('abre o ficheiro de um zip', () => {
    const content = Buffer.from(row(base));
    expect(
      unzipSingle(zipOf('20261214183000.export.CSV', content)).equals(content),
    ).toBe(true);
  });
});

describe('summarizeWorldEvents', () => {
  it('junta os quartos de hora sem repetir, conta cada janela e corta pelos de mais menções', () => {
    const at = gdeltStampToMs('20261214183000');
    const [a] = parseGdeltEvents(row(base));
    const [b] = parseGdeltEvents(
      row({
        ...base,
        0: '2',
        29: '4',
        31: '20',
        60: 'https://example.com/other',
      }),
    );
    const old = {
      ...b,
      id: 3,
      t: at - 3 * 60 * 60_000,
      url: 'https://example.com/old',
    };
    const later = { ...a, mentions: 7 };
    const result = summarizeWorldEvents(
      [
        { at: at - 3 * 60 * 60_000, events: [old] },
        { at: at - 15 * 60_000, events: [a, b] },
        { at, events: [later] },
      ],
      { 1: 1, 6: 1, 24: 1 },
    );
    expect(result.updatedAt).toBe(at);
    expect(result.windows[1]).toMatchObject({
      total: 2,
      byQuad: { 1: 1, 2: 0, 3: 0, 4: 1 },
    });
    expect(result.windows[6].total).toBe(3);
    // O de mais menções de cada janela (o mesmo nas três)
    expect(result.events).toHaveLength(1);
    const [row0] = result.events;
    expect(row0.slice(0, 8)).toEqual([
      2,
      0,
      31.222,
      121.458,
      4,
      5,
      result.strings.indexOf('050'),
      20,
    ]);
    expect(result.strings[row0[13] as number]).toBe(
      'https://example.com/other',
    );
  });
});
