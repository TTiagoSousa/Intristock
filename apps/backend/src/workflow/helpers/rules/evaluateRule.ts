import { parseLooseDate } from '../template/parseLooseDate';
import { parseLooseNumber } from '../template/parseLooseNumber';
import { plainKey } from '../template/plainKey';
import { valueText } from '../template/valueText';

/** As comparações de uma regra (o `if`, o `switch`, o `filter`). */
export const RULE_OPERATORS = [
  'equals',
  'not_equals',
  'contains',
  'not_contains',
  'gt',
  'gte',
  'lt',
  'lte',
  'empty',
  'not_empty',
] as const;
export type RuleOperator = (typeof RULE_OPERATORS)[number];

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && !value.trim()) ||
  (Array.isArray(value) && !value.length) ||
  (typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !Object.keys(value).length);

/** Os dois lados como números ou, não sendo, como datas (null: nenhum dos dois). */
function comparable(left: unknown, right: unknown): [number, number] | null {
  const a = parseLooseNumber(left);
  const b = parseLooseNumber(right);
  if (a !== null && b !== null) return [a, b];
  const da = parseLooseDate(left);
  const db = parseLooseDate(right);
  if (da && db) return [da.getTime(), db.getTime()];
  return null;
}

const same = (left: unknown, right: unknown) => {
  const numbers = [parseLooseNumber(left), parseLooseNumber(right)];
  if (
    numbers[0] !== null &&
    numbers[1] !== null &&
    typeof left !== 'boolean' &&
    typeof right !== 'boolean'
  )
    return numbers[0] === numbers[1];
  return plainKey(valueText(left)) === plainKey(valueText(right));
};

/** Se uma lista ou um texto tem o valor (sem acentos nem maiúsculas). */
const contains = (left: unknown, right: unknown) => {
  if (Array.isArray(left)) return left.some((item) => same(item, right));
  return plainKey(valueText(left)).includes(plainKey(valueText(right)));
};

/**
 * Uma regra: o valor da esquerda contra o da direita. Os iguais e os «contém» não contam
 * acentos nem maiúsculas (numa lista, «contém» procura um elemento igual); os maiores e
 * menores comparam números (`1.234,5` incluído) ou datas. Sem os dois lados comparáveis,
 * um maior ou menor é falso.
 */
export function evaluateRule(
  left: unknown,
  operator: string,
  right: unknown,
): boolean {
  switch (operator) {
    case 'equals':
      return same(left, right);
    case 'not_equals':
      return !same(left, right);
    case 'contains':
      return contains(left, right);
    case 'not_contains':
      return !contains(left, right);
    case 'empty':
      return isEmpty(left);
    case 'not_empty':
      return !isEmpty(left);
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const pair = comparable(left, right);
      if (!pair) return false;
      const [a, b] = pair;
      if (operator === 'gt') return a > b;
      if (operator === 'gte') return a >= b;
      if (operator === 'lt') return a < b;
      return a <= b;
    }
    default:
      return false;
  }
}
