/** Um pedido ao Google pendurado segurava a volta das regras (e o passo) para sempre. */
export const GOOGLE_TIMEOUT_MS = 30_000;

const MAX_RETRIES = 4;
const BASE_RETRY_DELAY_MS = 500;
/** O máximo que se espera por uma nova tentativa (o Retry-After pode pedir muito mais). */
const MAX_RETRY_DELAY_MS = 30_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Um erro de uma API do Google, com o estado HTTP. */
export class GoogleApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'GoogleApiError';
  }
}

async function isRateLimited(response: Response): Promise<boolean> {
  const body = await response
    .clone()
    .text()
    .catch(() => '');
  return /rateLimitExceeded|userRateLimitExceeded|quotaExceeded|Quota exceeded/i.test(
    body,
  );
}

/**
 * Todos os pedidos às APIs do Google passam por aqui: com tempo máximo e, num 429, num 403
 * de quota ou num 5xx, espera e repete (o que o Google recomenda), respeitando o
 * Retry-After até 30 s.
 */
export async function googleFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init.body && typeof init.body === 'string'
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
    });
    const limited =
      response.status === 429 ||
      (response.status === 403 && (await isRateLimited(response)));
    const retryable = limited || response.status >= 500;
    if (!retryable || attempt >= MAX_RETRIES) return response;
    const retryAfter = Number(response.headers.get('retry-after'));
    const delay =
      Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : BASE_RETRY_DELAY_MS * 2 ** attempt;
    if (delay > MAX_RETRY_DELAY_MS) return response;
    await sleep(delay);
  }
}

/** Lê o JSON de uma resposta boa; numa má, lança com o estado e o início da mensagem. */
export async function googleJson<T>(
  response: Response,
  what: string,
): Promise<T> {
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    let detail = body.slice(0, 200);
    try {
      const parsed = JSON.parse(body) as { error?: { message?: string } };
      if (parsed.error?.message) detail = parsed.error.message;
    } catch {
      // fica o texto
    }
    throw new GoogleApiError(
      response.status,
      `${what}: ${response.status}${detail ? ` ${detail}` : ''}`,
    );
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
