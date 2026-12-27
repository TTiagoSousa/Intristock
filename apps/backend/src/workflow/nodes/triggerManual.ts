import { NodeDefinition } from './nodeTypes';

/** Corre quando alguém carrega em «Correr agora» (com `workflows.run` e o papel runner). */
export const triggerManual: NodeDefinition = {
  type: 'trigger.manual',
  category: 'trigger',
  app: 'core',
  ports: ['out'],
  trigger: 'manual',
  config: [],
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
