import { dynamicPorts } from '../dynamicPorts';
import { evaluateRule } from './evaluateRule';
import { matchRules } from './matchRules';

describe('regras das condições', () => {
  it('compara textos sem maiúsculas e números escritos à portuguesa', () => {
    expect(evaluateRule('Bug', 'equals', 'bug')).toBe(true);
    expect(evaluateRule('1.234,50', 'gt', '1000')).toBe(true);
    expect(evaluateRule(5, 'lte', '5')).toBe(true);
    expect(evaluateRule(['bug', 'ui'], 'contains', 'ui')).toBe(true);
    expect(evaluateRule('olá', 'not_contains', 'x')).toBe(true);
  });

  it('vazio e não vazio', () => {
    expect(evaluateRule([], 'empty', null)).toBe(true);
    expect(evaluateRule('  ', 'empty', null)).toBe(true);
    expect(evaluateRule({ a: 1 }, 'not_empty', null)).toBe(true);
  });

  it('as datas comparam-se como datas', () => {
    expect(evaluateRule('2026-03-02', 'gt', '01/03/2026')).toBe(true);
  });

  it('todas ou qualquer uma, com fichas', () => {
    const data = { issue: { labels: ['bug'], comments: 3 } };
    const rules = [
      { left: '{{issue.labels}}', operator: 'contains', right: 'bug' },
      { left: '{{issue.comments}}', operator: 'gt', right: '10' },
    ];
    expect(matchRules({ match: 'all', rules }, data)).toBe(false);
    expect(matchRules({ match: 'any', rules }, data)).toBe(true);
    expect(matchRules({ match: 'all', rules: [] }, data)).toBe(true);
  });

  it('as portas de um switch vêm dos casos (sem repetidas nem reservadas)', () => {
    const config = {
      cases: [
        { port: 'alta' },
        { port: 'baixa' },
        { port: 'alta' },
        { port: 'error' },
        { port: '' },
      ],
    };
    expect(dynamicPorts(config, 'cases')).toEqual(['alta', 'baixa']);
    expect(dynamicPorts({}, 'cases')).toEqual([]);
  });
});
