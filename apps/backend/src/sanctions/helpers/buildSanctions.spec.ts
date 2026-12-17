import { buildSanctions } from './buildSanctions';
import { EuSanctionsRegime } from './sanctionTypes';

const regime = (
  id: number,
  code: string | null,
  by: string,
  measures: number[],
  type = 0,
): EuSanctionsRegime => ({
  id,
  type,
  specification: ` Regime ${id} `,
  expiration: id === 1 ? 1_800_000_000 : null,
  adopted_by: { data: { title: by } },
  country: code ? { data: { code } } : { data: [] },
  measures: { data: measures.map((m) => ({ type: { data: { id: m } } })) },
});

describe('buildSanctions', () => {
  it('passa os regimes por país, com o tema das medidas e o peso', () => {
    const result = buildSanctions(
      [
        regime(1, 'RU', 'EU', [6, 18, 11, 41]),
        regime(2, 'AF', 'UN', [4, 6, 18]),
        regime(3, 'BA', 'UN and EU', [6, 18, 999]),
        // Só pedidos de indemnização ou o estatuto de bloqueio: fica de fora
        regime(4, 'RS', 'EU', [17]),
        regime(5, 'US', 'EU', [65]),
        // Temático, sem país
        regime(6, null, 'EU', [6], 1),
      ],
      1000,
    );
    expect(result.regimes.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(result.regimes[0]).toEqual({
      id: 1,
      country: '643',
      countryCode: 'RU',
      by: ['EU'],
      title: 'Regime 1',
      categories: ['assets', 'travel', 'finance', 'energy'],
      level: 'sectoral',
      measures: 4,
      expiresAt: 1_800_000_000_000,
      url: 'https://www.sanctionsmap.eu/#/main/details/1/',
    });
    expect(result.regimes[1]).toMatchObject({
      country: '004',
      by: ['UN'],
      level: 'arms',
    });
    expect(result.regimes[2]).toMatchObject({
      by: ['EU', 'UN'],
      categories: ['assets', 'travel', 'other'],
      level: 'targeted',
    });
  });
});
