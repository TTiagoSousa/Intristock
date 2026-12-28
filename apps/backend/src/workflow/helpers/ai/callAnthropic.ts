/** A versão da Messages API com que se fala. */
const API_VERSION = '2023-06-01';
/** Os modelos com resposta de recurso no servidor quando o principal recusa (o Haiku não tem). */
const WITH_FALLBACK = new Set(['claude-sonnet-5-5', 'claude-opus-5-5']);
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/** Sem a chave da Anthropic em Definições → APIs. */
export const AI_NOT_CONFIGURED = 'AI_NOT_CONFIGURED';

export class AiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(`${code}: ${message}`);
  }
}

interface MessagesResponse {
  model?: string;
  stop_reason?: string | null;
  content?: { type: string; text?: string }[];
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { type?: string; message?: string };
}

/**
 * Um pedido à Messages API da Anthropic (o `fetch`, sem SDK): o pedido como mensagem do
 * utilizador, as instruções de sistema e o máximo de tokens; nos modelos que a têm, a
 * resposta de recurso do servidor quando o modelo recusa. Devolve o texto (os blocos de
 * texto juntos), o modelo que respondeu e os tokens. Uma recusa, um 4xx ou um 5xx são um
 * erro com o código; a chave nunca vai para o erro nem para o registo.
 */
export async function callAnthropic(
  config: { url: string; key: string },
  input: {
    model: string;
    system?: string;
    prompt: string;
    maxTokens: number;
    signal: AbortSignal;
  },
) {
  const fallback = WITH_FALLBACK.has(input.model);
  let response: Response;
  try {
    response = await fetch(`${config.url}/messages`, {
      method: 'POST',
      headers: {
        'x-api-key': config.key,
        'anthropic-version': API_VERSION,
        'content-type': 'application/json',
        ...(fallback ? { 'anthropic-beta': FALLBACK_BETA } : {}),
      },
      body: JSON.stringify({
        model: input.model,
        max_tokens: input.maxTokens,
        ...(input.system ? { system: input.system } : {}),
        messages: [{ role: 'user', content: input.prompt }],
        // A IA rápida: pouco esforço (classificar e tirar campos não pedem mais)
        output_config: { effort: 'low' },
        ...(fallback ? { fallbacks: 'default' } : {}),
      }),
      redirect: 'error',
      signal: input.signal,
    });
  } catch (error) {
    if (input.signal.aborted) throw error;
    throw new AiError(
      'AI_UNREACHABLE',
      'Não foi possível falar com a Anthropic',
    );
  }
  let body: MessagesResponse = {};
  try {
    body = (await response.json()) as MessagesResponse;
  } catch {
    // uma resposta sem JSON fica com o código HTTP
  }
  if (response.status === 401 || response.status === 403)
    throw new AiError('AI_KEY_REJECTED', 'A Anthropic recusou a chave');
  if (response.status === 429)
    throw new AiError(
      'AI_RATE_LIMITED',
      'A Anthropic limitou os pedidos; tenta mais tarde',
    );
  if (!response.ok)
    throw new AiError(
      'AI_FAILED',
      `A Anthropic respondeu ${response.status}${body.error?.message ? `: ${body.error.message.slice(0, 300)}` : ''}`,
    );
  if (body.stop_reason === 'refusal')
    throw new AiError('AI_REFUSED', 'O modelo recusou o pedido');
  const text = (body.content ?? [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('')
    .trim();
  return {
    text,
    model: body.model ?? input.model,
    usage: {
      inputTokens: body.usage?.input_tokens ?? 0,
      outputTokens: body.usage?.output_tokens ?? 0,
    },
  };
}
