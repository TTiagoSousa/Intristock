import { renderValue } from '../template/renderValue';
import { evaluateRule } from './evaluateRule';

export interface RuleSet {
  match: 'all' | 'any';
  rules: { left: unknown; operator: string; right: unknown }[];
}

/** O conjunto de regras de um campo `rules` (estragado ou vazio: nenhuma regra). */
export function readRuleSet(raw: unknown): RuleSet {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const rules = Array.isArray(value.rules)
    ? value.rules.flatMap((rule) => {
        if (!rule || typeof rule !== 'object') return [];
        const { left, operator, right } = rule as Record<string, unknown>;
        return typeof operator === 'string' ? [{ left, operator, right }] : [];
      })
    : [];
  return { match: value.match === 'any' ? 'any' : 'all', rules };
}

/**
 * Se as regras se cumprem com estes dados (os dois lados aceitam fichas; um lado que é só
 * uma ficha compara o valor como está, uma lista ou um número). `all`: todas; `any`:
 * pelo menos uma. Sem regras, cumpre-se.
 */
export function matchRules(raw: unknown, data: Record<string, unknown>) {
  const set = readRuleSet(raw);
  if (!set.rules.length) return true;
  const check = (rule: RuleSet['rules'][number]) =>
    evaluateRule(
      renderValue(rule.left, data),
      rule.operator,
      renderValue(rule.right, data),
    );
  return set.match === 'any' ? set.rules.some(check) : set.rules.every(check);
}
