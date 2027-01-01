import { NodeDefinition } from './nodeTypes';
import { GOOGLE_WRITE, googleAccountField } from './googleNode';

/**
 * Corre as regras de email da conta (as das Apps ligadas → Gmail → Regras), pela ordem
 * delas, na caixa de entrada ou em todo o email. Com um gatilho «De tanto em tanto tempo»
 * é o que as faz correr sozinhas.
 */
export const gmailRunRules: NodeDefinition = {
  type: 'gmail.run_rules',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  timeoutMs: 10 * 60_000,
  config: [
    googleAccountField('gmail'),
    {
      key: 'scope',
      kind: 'select',
      options: ['inbox', 'all'],
      default: 'inbox',
    },
  ],
  run: async (ctx) => {
    if (!ctx.deps.google)
      throw new Error('As contas Google não estão disponíveis');
    const connectionId = ctx.config.connectionId;
    if (typeof connectionId !== 'string' || !connectionId)
      throw new Error('O passo não tem conta Google escolhida');
    const scope = ctx.config.scope === 'all' ? 'all' : 'inbox';
    const result = await ctx.deps.google.runRules(
      ctx.companyId,
      connectionId,
      scope,
      ctx.signal,
    );
    return { output: { result } };
  },
};
