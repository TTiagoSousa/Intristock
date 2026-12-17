import { buildMilitaryBases } from './buildMilitaryBases';
import { WikidataBaseRow, WikidataLabel } from './militaryBaseTypes';

const WD = 'http://www.wikidata.org/entity/';

describe('buildMilitaryBases', () => {
  const labels = new Map<string, WikidataLabel>([
    ['Q1', { pt: 'Base Aérea de Ramstein', en: 'Ramstein Air Base' }],
    ['Q2', { en: 'Some Barracks' }],
    ['Q3', { pt: 'Posto da Gendarmerie' }],
    ['Q4', { pt: 'Posto avançado' }],
    ['Q5', {}],
    ['Q183', { pt: 'Alemanha', en: 'Germany' }],
    ['Q11', { pt: 'Força Aérea dos EUA', en: 'United States Air Force' }],
  ]);
  const classRoots = new Map<string, Set<string>>([
    ['Q695850', new Set(['Q695850'])],
    ['Q131263', new Set(['Q131263'])],
    ['Q83554028', new Set(['Q83554028', 'Q131263'])],
  ]);
  const row = (
    base: string,
    type: string,
    extra: Partial<WikidataBaseRow> = {},
  ): WikidataBaseRow => ({
    base: WD + base,
    type: WD + type,
    coord: 'Point(7.6 49.43)',
    ...extra,
  });

  it('junta as linhas de cada base, escolhe o tipo e marca as estrangeiras', () => {
    const rows = [
      row('Q1', 'Q131263', {
        country: WD + 'Q183',
        operator: WD + 'Q11',
        operatorCountry: WD + 'Q30',
        enArticle: 'https://en.wikipedia.org/wiki/Ramstein_Air_Base',
      }),
      row('Q1', 'Q695850', { country: WD + 'Q183' }),
      row('Q2', 'Q131263', {
        country: WD + 'Q183',
        operatorCountry: WD + 'Q183',
      }),
      row('Q3', 'Q83554028'),
      row('Q4', 'Q1321241', { coord: 'Point(-8.61 41.15)' }),
      row('Q5', 'Q131263'),
      row('Q6', 'Q131263', { coord: 'nada' }),
    ];
    const result = buildMilitaryBases(rows, labels, classRoots, 1000);
    const text = (index: number) => (index < 0 ? null : result.strings[index]);

    expect(result.loading).toBe(false);
    expect(result.updatedAt).toBe(1000);
    // Q3 é só da Gendarmerie, Q5 não tem nome, Q6 não tem coordenadas
    expect(result.bases.map((base) => base[0])).toEqual([1, 2, 4]);

    const [ramstein, barracks, outpost] = result.bases;
    expect(ramstein.slice(1, 4)).toEqual([7.6, 49.43, 0]);
    expect(text(ramstein[4])).toBe('Base Aérea de Ramstein');
    expect(text(ramstein[6])).toBe('Alemanha');
    expect(text(ramstein[9])).toBe('United States Air Force');
    expect(ramstein[10]).toBe(1);
    expect(text(ramstein[11])).toBeNull();
    expect(text(ramstein[12])).toBe('Ramstein_Air_Base');

    expect(barracks[3]).toBe(2);
    expect(text(barracks[4])).toBeNull();
    expect(text(barracks[5])).toBe('Some Barracks');
    expect(barracks[10]).toBe(0);

    expect(outpost.slice(1, 4)).toEqual([-8.61, 41.15, 3]);
  });
});
