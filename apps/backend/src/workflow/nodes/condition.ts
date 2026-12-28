import {
  CONDITION_CHECKS,
  evaluateCondition,
  isValidPattern,
} from '../helpers/evaluateCondition';
import { NodeDefinition } from './nodeTypes';

/** Compara a issue ou o PR do gatilho e segue por `yes` ou por `no`. */
export const condition: NodeDefinition = {
  type: 'condition',
  category: 'flow',
  app: 'github',
  ports: ['yes', 'no'],
  config: [
    {
      key: 'check',
      kind: 'select',
      options: [...CONDITION_CHECKS],
      required: true,
      default: 'label_contains',
    },
    { key: 'value', kind: 'text', maxLength: 200 },
  ],
  validate: (config) =>
    config.check === 'title_matches' && !isValidPattern(config.value)
      ? ['value']
      : [],
  run: (ctx) => {
    const item = ctx.data.item as Record<string, unknown> | undefined;
    const passed = evaluateCondition(
      typeof ctx.config.check === 'string' ? ctx.config.check : '',
      ctx.config.value,
      item,
    );
    return Promise.resolve({
      port: passed ? 'yes' : 'no',
      output: { passed },
    });
  },
};
