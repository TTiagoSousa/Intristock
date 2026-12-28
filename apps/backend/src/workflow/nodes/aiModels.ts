import { AiClient, ConfigField, NodeContext } from './nodeTypes';

/** Os modelos que os passos de IA podem escolher (o primeiro é o por omissão). */
export const AI_MODELS = [
  'claude-sonnet-5-5',
  'claude-haiku-5-5',
  'claude-opus-5-5',
];
export const DEFAULT_AI_MODEL = AI_MODELS[0];

export const AI_MODEL_FIELD: ConfigField = {
  key: 'model',
  kind: 'model',
  options: AI_MODELS,
  default: DEFAULT_AI_MODEL,
};

/** Os passos de IA têm mais tempo (um texto comprido demora). */
export const AI_TIMEOUT_MS = 120_000;

/** O modelo do passo (um que não é da lista volta ao por omissão) e o cliente. */
export function aiOf(ctx: NodeContext): { ai: AiClient; model: string } {
  if (!ctx.deps.ai) throw new Error('A IA não está disponível');
  const model =
    typeof ctx.config.model === 'string' && AI_MODELS.includes(ctx.config.model)
      ? ctx.config.model
      : DEFAULT_AI_MODEL;
  return { ai: ctx.deps.ai, model };
}
