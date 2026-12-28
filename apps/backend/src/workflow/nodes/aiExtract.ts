import { AI_MODEL_FIELD, AI_TIMEOUT_MS, aiOf } from './aiModels';
import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/** O objeto JSON de uma resposta (o primeiro `{…}`), ou null. */
export function parseJsonObject(
  answer: string,
): Record<string, unknown> | null {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const value: unknown = JSON.parse(answer.slice(start, end + 1));
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Tira campos de um texto: cada campo (`fields`: o nome e o que é) vem na saída com o
 * valor que a IA achou (ou null). Os campos ficam soltos (`{{<passo>.<nome>}}`) e em `fields`.
 */
export const aiExtract: NodeDefinition = {
  type: 'ai.extract',
  category: 'ai',
  app: 'ai',
  ports: ['out'],
  timeoutMs: AI_TIMEOUT_MS,
  config: [
    {
      key: 'text',
      kind: 'textarea',
      template: true,
      required: true,
      maxLength: 20000,
    },
    { key: 'fields', kind: 'fields', required: true, default: [] },
    AI_MODEL_FIELD,
  ],
  run: async (ctx) => {
    const { ai, model } = aiOf(ctx);
    const text = configText(ctx, 'text', 20000);
    if (!text) throw new Error('O texto ficou vazio');
    const fields = (Array.isArray(ctx.config.fields) ? ctx.config.fields : [])
      .map((entry) => entry as Record<string, unknown>)
      .filter((entry) => typeof entry?.key === 'string' && entry.key.trim())
      .map((entry) => ({
        key: String(entry.key).trim().slice(0, 80),
        hint: ctx.render(entry.value).trim().slice(0, 500),
      }));
    if (!fields.length) throw new Error('Falta dizer que campos tirar');
    const result = await ai.complete({
      model,
      system:
        'Tiras dados de textos. Responde só com um objeto JSON com exatamente estas chaves; um valor que o texto não tem fica null.',
      prompt: `Chaves:\n${fields
        .map((field) => `- ${field.key}${field.hint ? `: ${field.hint}` : ''}`)
        .join('\n')}\n\nTexto:\n${text}`,
      maxTokens: 2048,
      signal: ctx.signal,
    });
    const parsed = parseJsonObject(result.text);
    if (!parsed) throw new Error('A IA não respondeu com um objeto JSON');
    const values = Object.fromEntries(
      fields.map((field) => [field.key, parsed[field.key] ?? null]),
    );
    return {
      output: {
        ...values,
        fields: values,
        model: result.model,
        usage: result.usage,
      },
    };
  },
};
