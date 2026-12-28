import { configFlag, configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Avisa pessoas da empresa no sino (`workflow_notify`): os membros escolhidos (só os
 * ativos com conta) e, opcional, o dono. O título e o texto aceitam fichas. Sem ninguém
 * a avisar, falha.
 */
export const companyNotify: NodeDefinition = {
  type: 'company.notify',
  category: 'company',
  app: 'company',
  ports: ['out'],
  sideEffects: true,
  config: [
    { key: 'users', kind: 'users', default: [] },
    { key: 'includeOwner', kind: 'boolean', default: false },
    {
      key: 'title',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
    { key: 'body', kind: 'textarea', template: true, maxLength: 2000 },
  ],
  validate: (config) =>
    (Array.isArray(config.users) && config.users.length) ||
    config.includeOwner === true
      ? []
      : ['users'],
  run: async (ctx) => {
    if (!ctx.deps.notify) throw new Error('Os avisos não estão disponíveis');
    const memberIds = Array.isArray(ctx.config.users)
      ? ctx.config.users.filter((id): id is string => typeof id === 'string')
      : [];
    const title = configText(ctx, 'title', 200);
    if (!title) throw new Error('O aviso ficou sem título');
    ctx.signal.throwIfAborted();
    const { sent } = await ctx.deps.notify({
      companyId: ctx.companyId,
      workflowId: ctx.workflowId,
      memberIds,
      includeOwner: configFlag(ctx, 'includeOwner'),
      title,
      body: configText(ctx, 'body', 2000),
    });
    if (!sent)
      throw new Error(
        'Ninguém a avisar: nenhum dos escolhidos tem conta ativa',
      );
    return { output: { sent, title } };
  },
};
