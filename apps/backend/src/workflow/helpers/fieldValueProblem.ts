import { ConfigField } from '../nodes/nodeTypes';

const isText = (value: unknown, max?: number) =>
  typeof value === 'string' && (max === undefined || value.length <= max);
const isList = (value: unknown, max = 200) =>
  Array.isArray(value) && value.length <= max;
const isObject = (value: unknown) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;

/**
 * Se o valor (não vazio) de um campo não é do tipo dele: um texto no sítio de um texto
 * (com o máximo), uma das opções num `select`, um número nos limites (ou uma ficha), as
 * listas como listas. As regras finas de cada nó (o cron, os casos) estão no `validate`.
 */
export function fieldValueProblem(field: ConfigField, value: unknown): boolean {
  switch (field.kind) {
    case 'labels':
    case 'categories':
      return (
        !isList(value) ||
        !(value as unknown[]).every((item) => isText(item, 200))
      );
    case 'users':
      return (
        !isList(value) ||
        !(value as unknown[]).every((item) => isText(item, 64))
      );
    case 'days':
      return (
        !isList(value, 7) ||
        !(value as unknown[]).every(
          (item) =>
            Number.isInteger(item) &&
            (item as number) >= 0 &&
            (item as number) <= 6,
        )
      );
    case 'times':
      return (
        !isList(value, 48) ||
        !(value as unknown[]).every(
          (item) => typeof item === 'string' && TIME.test(item.trim()),
        )
      );
    case 'fields':
      return (
        !isList(value, 50) ||
        !(value as unknown[]).every(
          (item) =>
            isObject(item) && isText((item as Record<string, unknown>).key, 80),
        )
      );
    case 'cases':
      return !isList(value, 20) || !(value as unknown[]).every(isObject);
    case 'rules':
    case 'duration':
      return !isObject(value);
    case 'json':
      return JSON.stringify(value).length > 20_000;
    case 'boolean':
      return typeof value !== 'boolean';
    case 'number': {
      if (typeof value === 'string') return !value.includes('{{');
      if (typeof value !== 'number' || !Number.isFinite(value)) return true;
      return (
        (field.min !== undefined && value < field.min) ||
        (field.max !== undefined && value > field.max)
      );
    }
    case 'select':
    case 'model':
      return (
        typeof value !== 'string' ||
        (field.options !== undefined && !field.options.includes(value))
      );
    default:
      return !isText(value, field.maxLength);
  }
}
