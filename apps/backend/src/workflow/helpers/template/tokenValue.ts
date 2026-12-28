import { resolveToken } from './resolveToken';
import { templateFilter } from './templateFilter';

/** Um filtro e o argumento (entre aspas): ` | join: ", "`. */
const FILTER = /\|\s*([a-z]+)(?:\s*:\s*(?:"([^"]*)"|'([^']*)'))?/g;

/** O valor de uma ficha já partida: o caminho e os filtros, pela ordem. */
export function tokenValue(
  data: Record<string, unknown>,
  path: string,
  filters: string,
): unknown {
  let value = resolveToken(data, path);
  for (const match of filters.matchAll(FILTER))
    value = templateFilter(value, match[1], match[2] ?? match[3]);
  return value;
}
