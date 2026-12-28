import { AI_MODEL_FIELD, AI_TIMEOUT_MS, aiOf } from './aiModels';
import { configNumber, configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Escreve ou resume com o Claude: o pedido (com fichas) e, opcional, as instruções de
 * sistema; dá o texto em `text`. Sem a chave da Anthropic em Definições → APIs, falha
 * com `AI_NOT_CONFIGURED`.
 */
export const aiText: NodeDefinition = {
  type: 'ai.text',
  category: 'ai',
  app: 'ai',
  ports: ['out'],
  timeoutMs: AI_TIMEOUT_MS,
  config: [
    {
      key: 'prompt',
      kind: 'textarea',
      template: true,
      required: true,
      maxLength: 20000,
    },
    { key: 'system', kind: 'textarea', template: true, maxLength: 4000 },
    AI_MODEL_FIELD,
    { key: 'maxTokens', kind: 'number', min: 64, max: 8000, default: 1024 },
  ],
  run: async (ctx) => {
    const { ai, model } = aiOf(ctx);
    const prompt = configText(ctx, 'prompt', 20000);
    if (!prompt) throw new Error('O pedido à IA ficou vazio');
    const result = await ai.complete({
      model,
      system: configText(ctx, 'system', 4000) || undefined,
      prompt,
      maxTokens: configNumber(ctx, 'maxTokens', 1024, 64, 8000),
      signal: ctx.signal,
    });
    return {
      output: { text: result.text, model: result.model, usage: result.usage },
    };
  },
};
