import { NodeDefinition } from './nodeTypes';

/**
 * Corre quando outro workflow ligado da empresa falha (um em especial, ou qualquer um):
 * dá `{{trigger.workflow.name}}`, `{{trigger.failedRun.id}}`, `{{trigger.error}}` e o
 * passo que falhou (`{{trigger.node.name}}`). Nunca por causa de outro destes, nem dele.
 */
export const triggerError: NodeDefinition = {
  type: 'trigger.error',
  category: 'trigger',
  app: 'core',
  ports: ['out'],
  trigger: 'error',
  config: [{ key: 'workflowId', kind: 'workflow' }],
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
