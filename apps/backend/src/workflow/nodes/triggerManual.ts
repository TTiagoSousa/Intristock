import { NodeDefinition } from './nodeTypes';

/**
 * Corre quando alguém carrega em «Correr agora» (com `workflows.run` e o papel runner),
 * com ou sem dados (`POST …/run` com `data`): os campos ficam em `{{trigger.data.x}}` e
 * também soltos (`{{x}}`). `sample` são os dados que o editor propõe ao correr e simular.
 */
export const triggerManual: NodeDefinition = {
  type: 'trigger.manual',
  category: 'trigger',
  app: 'core',
  ports: ['out'],
  trigger: 'manual',
  config: [{ key: 'sample', kind: 'json' }],
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
