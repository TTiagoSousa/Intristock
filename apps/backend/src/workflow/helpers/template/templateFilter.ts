import { formatLisbonDate } from './formatLisbonDate';
import { parseLooseDate } from './parseLooseDate';
import { valueText } from './valueText';

/** Os filtros de uma ficha: `{{n2.items | count}}`, `{{n2.labels | join: " / "}}`… */
export const TEMPLATE_FILTERS = [
  'count',
  'join',
  'default',
  'json',
  'date',
  'first',
  'upper',
  'lower',
] as const;

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && !value.length);

/**
 * Um filtro aplicado a um valor: `count` (quantos numa lista, letras num texto, chaves
 * num objeto), `join` (a lista num texto, por omissão com `, `), `default` (o texto dado
 * quando está vazio), `json`, `date` (à hora de Lisboa, por omissão `dd/MM/yyyy HH:mm`),
 * `first`, `upper` e `lower`. Um filtro que não existe deixa o valor como está.
 */
export function templateFilter(
  value: unknown,
  name: string,
  argument?: string,
): unknown {
  switch (name) {
    case 'count':
      if (Array.isArray(value) || typeof value === 'string')
        return value.length;
      if (value && typeof value === 'object') return Object.keys(value).length;
      return 0;
    case 'join':
      return Array.isArray(value)
        ? value.map(valueText).join(argument ?? ', ')
        : valueText(value);
    case 'default':
      return isEmpty(value) ? (argument ?? '') : value;
    case 'json':
      return JSON.stringify(value ?? null);
    case 'date': {
      const date = parseLooseDate(value);
      return date ? formatLisbonDate(date, argument || undefined) : '';
    }
    case 'first':
      return Array.isArray(value) ? value[0] : value;
    case 'upper':
      return valueText(value).toUpperCase();
    case 'lower':
      return valueText(value).toLowerCase();
    default:
      return value;
  }
}
