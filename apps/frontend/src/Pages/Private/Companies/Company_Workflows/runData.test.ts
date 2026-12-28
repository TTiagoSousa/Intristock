import { describe, expect, it } from 'vitest';
import { pairsToData, parseRunData } from './runData';

describe('runData', () => {
  it('lê um objeto JSON e recusa o resto', () => {
    expect(parseRunData('')).toEqual({});
    expect(parseRunData('{"a": 1}')).toEqual({ a: 1 });
    expect(parseRunData('[1]')).toBeNull();
    expect(parseRunData('"x"')).toBeNull();
    expect(parseRunData('{a')).toBeNull();
  });

  it('junta os pares com os tipos de cada valor', () => {
    expect(
      pairsToData([
        { key: 'n', value: '12' },
        { key: 'ok', value: 'true' },
        { key: 'lista', value: '[1,2]' },
        { key: 'texto', value: 'olá' },
        { key: ' ', value: 'ignorado' },
      ]),
    ).toEqual({ n: 12, ok: true, lista: [1, 2], texto: 'olá' });
    expect(
      pairsToData([
        { key: 'a', value: '1' },
        { key: 'a', value: '2' },
      ]),
    ).toBeNull();
  });
});
