import { buildSubmarineCables, toCableDetail } from './buildSubmarineCables';

describe('buildSubmarineCables', () => {
  it('junta os troços do mesmo cabo, arredonda e tira os traçados vazios', () => {
    const result = buildSubmarineCables(
      [
        {
          properties: { id: 'a', name: 'Cabo A', color: '#ff0000' },
          geometry: {
            type: 'MultiLineString',
            coordinates: [
              [
                [-9.12345, 38.76543],
                [-20, 30],
              ],
              [[1, 1]],
            ],
          },
        },
        {
          properties: { id: 'a', name: 'Cabo A', color: '#ff0000' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
        },
        {
          properties: { id: 'b', name: 'Cabo B', color: 'red' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [5, 5],
              [6, 6],
            ],
          },
        },
      ],
      [
        {
          properties: { id: 'lisboa', name: 'Lisboa, Portugal' },
          geometry: { type: 'Point', coordinates: [-9.14444, 38.73611] },
        },
      ],
      1000,
    );
    expect(result.cables).toEqual([
      [
        'a',
        'Cabo A',
        '#ff0000',
        [
          [
            [-9.123, 38.765],
            [-20, 30],
          ],
          [
            [0, 0],
            [1, 1],
          ],
        ],
      ],
      [
        'b',
        'Cabo B',
        '#939597',
        [
          [
            [5, 5],
            [6, 6],
          ],
        ],
      ],
    ]);
    expect(result.landings).toEqual([
      ['lisboa', 'Lisboa, Portugal', -9.144, 38.736],
    ]);
  });

  it('passa a ficha para os nomes do IntriStock', () => {
    expect(
      toCableDetail({
        id: '2africa',
        name: '2Africa',
        length: '45,000 km',
        rfs_year: 2024,
        is_planned: false,
        landing_points: [
          { id: 'luanda', name: 'Luanda, Angola', country: 'Angola' },
        ],
      }),
    ).toEqual({
      id: '2africa',
      name: '2Africa',
      length: '45,000 km',
      owners: null,
      suppliers: null,
      rfsYear: 2024,
      planned: false,
      url: null,
      landingPoints: [
        { id: 'luanda', name: 'Luanda, Angola', country: 'Angola' },
      ],
    });
  });
});
