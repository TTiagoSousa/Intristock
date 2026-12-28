import { badPortEntries, dynamicPorts } from '../helpers/dynamicPorts';
import { plainKey } from '../helpers/template/plainKey';
import { AI_MODEL_FIELD, AI_TIMEOUT_MS, aiOf } from './aiModels';
import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/** A categoria que a resposta escolheu (sem acentos nem maiúsculas; null: nenhuma). */
export function matchCategory(
  answer: string,
  categories: string[],
): string | null {
  const clean = plainKey(answer.replace(/^["'«\s]+|["'»\s.!]+$/g, ''));
  const exact = categories.find((category) => plainKey(category) === clean);
  if (exact) return exact;
  const inside = categories.filter((category) =>
    clean.includes(plainKey(category)),
  );
  return inside.length === 1 ? inside[0] : null;
}

/**
 * Classifica um texto numa das categorias (cada uma é uma porta, pela ordem); uma
 * resposta que não é nenhuma segue por `other`. Dá a categoria em `category`.
 */
export const aiClassify: NodeDefinition = {
  type: 'ai.classify',
  category: 'ai',
  app: 'ai',
  ports: ['other'],
  portsFrom: 'categories',
  timeoutMs: AI_TIMEOUT_MS,
  config: [
    {
      key: 'text',
      kind: 'textarea',
      template: true,
      required: true,
      maxLength: 20000,
    },
    { key: 'categories', kind: 'categories', required: true, default: [] },
    { key: 'instructions', kind: 'textarea', template: true, maxLength: 4000 },
    AI_MODEL_FIELD,
  ],
  validate: (config) =>
    dynamicPorts(config, 'categories').length < 2 ||
    badPortEntries(config, 'categories')
      ? ['categories']
      : [],
  run: async (ctx) => {
    const { ai, model } = aiOf(ctx);
    const categories = dynamicPorts(ctx.config, 'categories');
    const text = configText(ctx, 'text', 20000);
    if (!text) throw new Error('O texto a classificar ficou vazio');
    const instructions = configText(ctx, 'instructions', 4000);
    const result = await ai.complete({
      model,
      system:
        'Classificas textos. Escolhe UMA categoria da lista e responde só com o nome dela, exatamente como está escrito, sem mais nada.',
      prompt: [
        `Categorias:\n${categories.map((category) => `- ${category}`).join('\n')}`,
        instructions ? `Instruções:\n${instructions}` : '',
        `Texto:\n${text}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      maxTokens: 512,
      signal: ctx.signal,
    });
    const category = matchCategory(result.text, categories);
    return {
      port: category ?? 'other',
      output: {
        category,
        answer: result.text,
        model: result.model,
        usage: result.usage,
      },
    };
  },
};
