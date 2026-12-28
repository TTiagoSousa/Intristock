import { NodeDefinition } from './nodeTypes';

/**
 * Corre quando outro workflow da empresa o chama (o passo «Correr workflow»): os dados
 * que ele passa ficam em `{{trigger.data.x}}` (e soltos, `{{x}}`). O resultado que
 * devolve é o do «Finalizar», ou o do último passo.
 */
export const triggerSubworkflow: NodeDefinition = {
  type: 'trigger.subworkflow',
  category: 'trigger',
  app: 'core',
  ports: ['out'],
  trigger: 'subworkflow',
  config: [{ key: 'sample', kind: 'json' }],
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
