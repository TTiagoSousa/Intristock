import { matchRules, readRuleSet } from '../helpers/rules/matchRules';
import { configList } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/** No máximo tantos itens numa lista filtrada. */
const MAX_ITEMS = 1000;

/**
 * Fica com os itens de uma lista (`{{n2.payments}}`) que cumprem as regras: cada item
 * vê-se como `{{item.x}}` (e a posição em `{{index}}`). Sai por `out` com os que ficaram;
 * sem nenhum, por `empty`.
 */
export const flowFilter: NodeDefinition = {
  type: 'flow.filter',
  category: 'flow',
  app: 'core',
  ports: ['out', 'empty'],
  config: [
    {
      key: 'items',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 500,
    },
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
    const list = configList(ctx, 'items').slice(0, MAX_ITEMS);
    const items = list.filter((item, index) =>
      matchRules(ctx.config.rules, { ...ctx.data, item, index }),
    );
    return Promise.resolve({
      port: items.length ? 'out' : 'empty',
      output: {
        items,
        count: items.length,
        removed: list.length - items.length,
      },
    });
  },
};
