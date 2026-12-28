import { matchRules, readRuleSet } from '../helpers/rules/matchRules';
import { NodeDefinition } from './nodeTypes';

/**
 * Compara valores (com fichas) e segue por `yes` ou por `no`: todas as regras (`all`)
 * ou pelo menos uma (`any`). Iguais e «contém» sem contar acentos nem maiúsculas; maior e
 * menor em números ou datas.
 */
export const flowIf: NodeDefinition = {
  type: 'flow.if',
  category: 'flow',
  app: 'core',
  ports: ['yes', 'no'],
  config: [
    {
      key: 'rules',
      kind: 'rules',
      required: true,
      default: { match: 'all', rules: [] },
    },
  ],
  validate: (config) =>
    readRuleSet(config.rules).rules.length ? [] : ['rules'],
  run: (ctx) => {
    const passed = matchRules(ctx.config.rules, ctx.data);
    return Promise.resolve({ port: passed ? 'yes' : 'no', output: { passed } });
  },
};
