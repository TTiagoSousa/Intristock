import { badPortEntries, dynamicPorts } from '../helpers/dynamicPorts';
import { matchRules } from '../helpers/rules/matchRules';
import { NodeDefinition } from './nodeTypes';

/**
 * Segue pela porta do primeiro caso cujas regras se cumprem (cada caso, `{ port, match,
 * rules }`, é uma porta com o nome dele); nenhum, pela `other`.
 */
export const flowSwitch: NodeDefinition = {
  type: 'flow.switch',
  category: 'flow',
  app: 'core',
  ports: ['other'],
  portsFrom: 'cases',
  config: [{ key: 'cases', kind: 'cases', required: true, default: [] }],
  validate: (config) =>
    !dynamicPorts(config, 'cases').length || badPortEntries(config, 'cases')
      ? ['cases']
      : [],
  run: (ctx) => {
    const ports = dynamicPorts(ctx.config, 'cases');
    const cases = Array.isArray(ctx.config.cases) ? ctx.config.cases : [];
    for (const entry of cases) {
      if (!entry || typeof entry !== 'object') continue;
      const port = String((entry as Record<string, unknown>).port ?? '').trim();
      if (!ports.includes(port)) continue;
      if (matchRules(entry, ctx.data))
        return Promise.resolve({ port, output: { matched: port } });
    }
    return Promise.resolve({ port: 'other', output: { matched: null } });
  },
};
