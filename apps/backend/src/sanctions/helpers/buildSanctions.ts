import { isoNumeric } from 'src/common/geo/isoNumeric';
import {
  EuSanctionsRegime,
  SANCTION_CATEGORIES,
  SanctionCategory,
  SanctionLevel,
  SanctionRegime,
  SanctionsResponse,
} from './sanctionTypes';

// Os tipos de medida do EU Sanctions Map (o id) por tema; os que não estão aqui contam como `other`
const CATEGORY_OF: Record<number, SanctionCategory> = {
  2: 'arms',
  3: 'arms',
  4: 'arms',
  5: 'arms',
  40: 'arms',
  56: 'arms',
  6: 'assets',
  18: 'travel',
  11: 'finance',
  14: 'finance',
  30: 'finance',
  21: 'energy',
  26: 'energy',
  41: 'energy',
  42: 'energy',
  51: 'energy',
  58: 'energy',
  63: 'energy',
  12: 'transport',
  16: 'transport',
  43: 'transport',
  50: 'transport',
  52: 'transport',
  53: 'transport',
  28: 'services',
  29: 'services',
  57: 'services',
  59: 'services',
  64: 'services',
  7: 'trade',
  8: 'trade',
  19: 'trade',
  20: 'trade',
  22: 'trade',
  23: 'trade',
  24: 'trade',
  25: 'trade',
  27: 'trade',
  33: 'trade',
  34: 'trade',
  35: 'trade',
  36: 'trade',
  37: 'trade',
  39: 'trade',
  44: 'trade',
  45: 'trade',
  46: 'trade',
  47: 'trade',
  48: 'trade',
  49: 'trade',
  55: 'trade',
  61: 'trade',
  62: 'trade',
};
// Não são sanções a um país: não satisfazer pedidos de indemnização (as antigas) e a proteção contra as leis de fora
// (o «estatuto de bloqueio», contra as sanções dos EUA)
const IGNORED = new Set([17, 65]);
const SECTORAL = new Set<SanctionCategory>([
  'finance',
  'trade',
  'energy',
  'transport',
  'services',
]);
// O regime de um país é do tipo 0; os temáticos (terrorismo, ciberataques, direitos humanos) não têm país
const COUNTRY_REGIME = 0;

const levelOf = (categories: Set<SanctionCategory>): SanctionLevel =>
  [...categories].some((category) => SECTORAL.has(category))
    ? 'sectoral'
    : categories.has('arms')
      ? 'arms'
      : 'targeted';

/** Os regimes de sanções por país (UE e ONU), do EU Sanctions Map, no formato do IntriStock. */
export function buildSanctions(
  regimes: EuSanctionsRegime[],
  updatedAt: number,
): SanctionsResponse {
  const result: SanctionRegime[] = [];
  for (const regime of regimes) {
    const country = regime.country?.data;
    const code =
      country && !Array.isArray(country) ? country.code?.toUpperCase() : null;
    if (regime.type !== COUNTRY_REGIME || !code) continue;
    const ids = (regime.measures?.data ?? [])
      .map((measure) => measure.type?.data?.id)
      .filter((id): id is number => typeof id === 'number')
      .filter((id) => !IGNORED.has(id));
    if (!ids.length) continue;
    const categories = new Set(ids.map((id) => CATEGORY_OF[id] ?? 'other'));
    const adoptedBy = regime.adopted_by?.data?.title ?? '';
    const by = (['EU', 'UN'] as const).filter((who) =>
      adoptedBy.split(/\s+and\s+/i).includes(who),
    );
    result.push({
      id: regime.id,
      country: isoNumeric(code),
      countryCode: code,
      by: by.length ? [...by] : ['EU'],
      title: regime.specification.trim(),
      categories: SANCTION_CATEGORIES.filter((category) =>
        categories.has(category),
      ),
      level: levelOf(categories),
      measures: ids.length,
      expiresAt: regime.expiration ? regime.expiration * 1000 : null,
      url: `https://www.sanctionsmap.eu/#/main/details/${regime.id}/`,
    });
  }
  return { updatedAt, regimes: result };
}
