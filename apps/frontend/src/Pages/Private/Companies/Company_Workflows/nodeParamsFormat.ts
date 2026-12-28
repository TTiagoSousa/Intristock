import type { TFunction } from 'i18next';
import type { Config_Field } from '../../../../Hooks/Workflows/workflowTypes';
import { typeKey } from './workflowFormat';

// O que os campos de um passo leem e escrevem na configuração (sem o ecrã): os
// valores vêm de JSON guardado e podem vir incompletos, por isso cada leitura
// devolve sempre uma forma completa.

// Os do backend (`helpers/rules/evaluateRule.ts`)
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

// Os operadores que não comparam com nada (o lado direito não aparece)
const NO_RIGHT = new Set(['empty', 'not_empty']);
export const ruleNeedsRight = (operator: string) => !NO_RIGHT.has(operator);

export const DURATION_UNITS = ['seconds', 'minutes', 'hours', 'days'] as const;

// 0 = segunda … 6 = domingo (como o backend)
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

export const CRON_PRESETS = [
  { key: 'everyHour', value: '0 * * * *' },
  { key: 'everyDay', value: '0 9 * * *' },
  { key: 'weekdays', value: '0 9 * * 1-5' },
  { key: 'monday', value: '0 9 * * 1' },
  { key: 'monthly', value: '0 9 1 * *' },
];

export interface Rule {
  left: string;
  operator: string;
  right: string;
}

export interface Rule_Group {
  match: 'all' | 'any';
  rules: Rule[];
}

export interface Case_Entry extends Rule_Group {
  port: string;
}

export interface Field_Entry {
  key: string;
  value: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown) => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');

const readRule = (value: unknown): Rule => {
  const record = isRecord(value) ? value : {};
  return {
    left: text(record.left),
    operator: typeof record.operator === 'string' && record.operator ? record.operator : 'equals',
    right: text(record.right),
  };
};

export const readRules = (value: unknown): Rule_Group => {
  const record = isRecord(value) ? value : {};
  return {
    match: record.match === 'any' ? 'any' : 'all',
    rules: Array.isArray(record.rules) ? record.rules.map(readRule) : [],
  };
};

export const readCases = (value: unknown): Case_Entry[] =>
  Array.isArray(value)
    ? value.map((item) => {
        const record = isRecord(item) ? item : {};
        return { port: text(record.port), ...readRules(record) };
      })
    : [];

export const readFields = (value: unknown): Field_Entry[] =>
  Array.isArray(value)
    ? value.map((item) => {
        const record = isRecord(item) ? item : {};
        return { key: text(record.key), value: text(record.value) };
      })
    : [];

export const readStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export const readDuration = (value: unknown): { amount: number | null; unit: string } => {
  const record = isRecord(value) ? value : {};
  const unit = typeof record.unit === 'string' && (DURATION_UNITS as readonly string[]).includes(record.unit);
  return {
    amount: typeof record.amount === 'number' && Number.isFinite(record.amount) ? record.amount : null,
    unit: unit ? (record.unit as string) : 'minutes',
  };
};

// Um campo de uma expressão cron: `*`, `*/5`, `1-5`, `1,3,5`, `1-10/2`
const CRON_PART = /^(\*|\d+(-\d+)?)(\/\d+)?(,(\*|\d+(-\d+)?)(\/\d+)?)*$/;

/** Cinco campos (minuto, hora, dia, mês, dia da semana), cada um com números, intervalos, listas e passos. */
export const isValidCron = (value: string) => {
  const parts = value.trim().split(/\s+/);
  return parts.length === 5 && parts.every((part) => CRON_PART.test(part));
};

/** Vazio para o obrigatório: sem valor, um texto em branco, uma lista vazia ou regras sem nenhuma. */
export const isEmptyValue = (value: unknown): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return !value.trim();
  if (Array.isArray(value)) return value.length === 0;
  if (isRecord(value) && Array.isArray(value.rules)) return value.rules.length === 0;
  if (isRecord(value) && 'amount' in value) return value.amount === null || value.amount === undefined;
  return false;
};

const same = (first: unknown, second: unknown) =>
  first === second || JSON.stringify(first ?? null) === JSON.stringify(second ?? null);

/** O `showIf` de um campo: aparece quando o outro campo (ou o valor por omissão dele) é um dos valores. */
export const isVisible = (field: Config_Field, config: Record<string, unknown>, fields: Config_Field[]) => {
  if (!field.showIf) return true;
  const other = fields.find((item) => item.key === field.showIf!.key);
  const current = config[field.showIf.key] ?? other?.default;
  return field.showIf.equals.some((value) => same(value, current));
};

/** Um nome de porta que ainda não existe (`caso`, `caso 2`, `caso 3`…). */
export const uniquePort = (base: string, taken: string[]) => {
  if (!taken.includes(base)) return base;
  let index = 2;
  while (taken.includes(`${base} ${index}`)) index += 1;
  return `${base} ${index}`;
};

/** O nome de um campo: o do passo (`workflows.nodes.<tipo>.fields.<campo>.label`), senão o geral, senão a chave. */
export const fieldLabel = (t: TFunction, type: string, field: string) =>
  t(`workflows.nodes.${typeKey(type)}.fields.${field}.label`, {
    defaultValue: t(`workflows.fields.${field}`, { defaultValue: field }),
  });
