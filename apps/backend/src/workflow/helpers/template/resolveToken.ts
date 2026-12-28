import { plainKey } from './plainKey';

const own = (value: object, key: string) =>
  Object.prototype.hasOwnProperty.call(value, key);

/**
 * O valor de um caminho (`issue.title`, `n3.items.0.name`) dentro dos dados, indefinido se
 * não existir. Cada parte procura primeiro o nome exato e depois sem acentos nem
 * maiúsculas (`{{n2.descricao}}` acha `Descrição`); numa lista, um número é a posição.
 * Nunca sobe ao protótipo.
 */
export function resolveToken(
  data: Record<string, unknown>,
  path: string,
): unknown {
  let value: unknown = data;
  for (const key of path.split('.')) {
    if (!value || typeof value !== 'object') return undefined;
    if (Array.isArray(value)) {
      if (!/^\d+$/.test(key)) return undefined;
      value = value[Number(key)];
      continue;
    }
    const record = value as Record<string, unknown>;
    if (own(record, key)) {
      value = record[key];
      continue;
    }
    const wanted = plainKey(key);
    const match = Object.keys(record).find((name) => plainKey(name) === wanted);
    if (match === undefined) return undefined;
    value = record[match];
  }
  return value;
}
