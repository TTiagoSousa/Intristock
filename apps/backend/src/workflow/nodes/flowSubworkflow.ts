import { MAX_CALL_DEPTH } from '../workflow.types';
import { configFields, configFlag } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Corre outro workflow da empresa (com o gatilho «Chamado por outro workflow») com os
 * dados dados (`data`, com fichas) e, com `wait`, espera que acabe e segue com o
 * resultado dele (`result`); se ele falhar, este passo falha. Sem `wait` segue logo com o
 * id da execução. No máximo 3 workflows uns dentro dos outros, e nenhum se chama a si
 * próprio pelo caminho.
 */
export const flowSubworkflow: NodeDefinition = {
  type: 'flow.subworkflow',
  category: 'flow',
  app: 'core',
  ports: ['out'],
  sideEffects: true,
  config: [
    { key: 'workflowId', kind: 'workflow', required: true },
    { key: 'data', kind: 'fields', default: [] },
    { key: 'wait', kind: 'boolean', default: true },
  ],
  run: async (ctx) => {
    const workflowId =
      typeof ctx.config.workflowId === 'string' ? ctx.config.workflowId : '';
    if (!workflowId) throw new Error('Falta escolher o workflow');
    const chain = [...ctx.callChain, ctx.workflowId];
    if (chain.includes(workflowId))
      throw new Error('Um workflow não se chama a si próprio pelo caminho');
    if (chain.length >= MAX_CALL_DEPTH + 1)
      throw new Error(
        `No máximo ${MAX_CALL_DEPTH} workflows uns dentro dos outros`,
      );
    const target = await ctx.deps.workflows?.findWorkflow(workflowId);
    if (!target || target.companyId !== ctx.companyId)
      throw new Error('O workflow a chamar já não existe nesta empresa');
    if (target.triggerType !== 'trigger.subworkflow')
      throw new Error(
        `O workflow "${target.name}" não começa por «Chamado por outro workflow»`,
      );
    const wait = configFlag(ctx, 'wait', true);
    return {
      output: { workflowId, workflow: target.name, wait },
      subworkflow: { workflowId, data: configFields(ctx, 'data'), wait },
    };
  },
};
