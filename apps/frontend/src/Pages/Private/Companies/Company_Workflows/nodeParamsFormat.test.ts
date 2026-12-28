import { describe, expect, it } from 'vitest';
import type { Config_Field } from '../../../../Hooks/Workflows/workflowTypes';
import {
  isEmptyValue,
  isValidCron,
  isVisible,
  readCases,
  readDuration,
  readFields,
  readRules,
  ruleNeedsRight,
  uniquePort,
} from './nodeParamsFormat';

describe('nodeParamsFormat', () => {
  it('lê regras, casos e pares incompletos numa forma completa', () => {
    expect(readRules(undefined)).toEqual({ match: 'all', rules: [] });
    expect(readRules({ match: 'any', rules: [{ left: '{{a}}' }] })).toEqual({
      match: 'any',
      rules: [{ left: '{{a}}', operator: 'equals', right: '' }],
    });
    expect(readCases([{ port: 'alta', rules: [] }, null])).toEqual([
      { port: 'alta', match: 'all', rules: [] },
      { port: '', match: 'all', rules: [] },
    ]);
    expect(readFields([{ key: 'a', value: 3 }])).toEqual([{ key: 'a', value: '3' }]);
    expect(readDuration({ amount: 5, unit: 'weeks' })).toEqual({ amount: 5, unit: 'minutes' });
  });

  it('valida as expressões cron de 5 campos', () => {
    expect(isValidCron('0 9 * * 1-5')).toBe(true);
    expect(isValidCron('*/15 8-18 1,15 * *')).toBe(true);
    expect(isValidCron('0 9 * *')).toBe(false);
    expect(isValidCron('a 9 * * *')).toBe(false);
  });

  it('sabe o que é vazio para o obrigatório', () => {
    expect(isEmptyValue('  ')).toBe(true);
    expect(isEmptyValue([])).toBe(true);
    expect(isEmptyValue({ match: 'all', rules: [] })).toBe(true);
    expect(isEmptyValue({ amount: null, unit: 'minutes' })).toBe(true);
    expect(isEmptyValue(0)).toBe(false);
    expect(isEmptyValue(false)).toBe(false);
  });

  it('mostra um campo pelo showIf, também com o valor por omissão do outro', () => {
    const fields: Config_Field[] = [
      { key: 'mode', kind: 'select', options: ['a', 'b'], default: 'a' },
      { key: 'x', kind: 'text', showIf: { key: 'mode', equals: ['b'] } },
    ];
    expect(isVisible(fields[1], {}, fields)).toBe(false);
    expect(isVisible(fields[1], { mode: 'b' }, fields)).toBe(true);
    expect(isVisible(fields[0], {}, fields)).toBe(true);
  });

  it('dá nomes de porta novos e sabe que operadores não comparam', () => {
    expect(uniquePort('caso', ['caso', 'caso 2'])).toBe('caso 3');
    expect(uniquePort('caso', [])).toBe('caso');
    expect(ruleNeedsRight('empty')).toBe(false);
    expect(ruleNeedsRight('equals')).toBe(true);
  });
});
