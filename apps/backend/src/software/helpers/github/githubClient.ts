import { nextLinkUrl } from './nextLinkUrl';

// A API REST do GitHub: o token como Bearer, a versão fixada e as listas às páginas pelo
// cabeçalho `Link` (`rel="next"`). Escreve-se nas issues (fechar e reabrir, `githubPatch`; criar e
// comentar, `githubPost`, os passos dos workflows).
const API_URL = 'https://api.github.com';
const API_VERSION = '2022-11-28';
const TIMEOUT_MS = 20_000;
// Um limite para uma lista que nunca acabe (numa volta; a leitura das issues continua na seguinte)
export const MAX_PAGES = 100;

export class GithubError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    // O limite de pedidos (um 403 ou 429 que não diz nada sobre as permissões)
    readonly rateLimited = false,
  ) {
    super(message);
  }
}

export const GITHUB_UNREACHABLE = 'Não foi possível falar com o GitHub';

/** A mensagem de uma resposta que não é 2xx: o token, as permissões ou o limite de pedidos. */
function errorOf(response: Response): GithubError {
  const remaining = response.headers.get('x-ratelimit-remaining');
  if (
    response.status === 429 ||
    (response.status === 403 && remaining === '0')
  ) {
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    const when =
      Number.isFinite(reset) && reset > 0
        ? ` (volta às ${new Date(reset * 1000).toISOString().slice(11, 16)} UTC)`
        : '';
    return new GithubError(
      `O GitHub limitou os pedidos deste token${when}`,
      response.status,
      true,
    );
  }
  if (response.status === 401)
    return new GithubError(
      'O GitHub recusou o token (inválido ou expirado)',
      401,
    );
  if (response.status === 403)
    return new GithubError('O token não tem acesso a isto no GitHub', 403);
  if (response.status === 404)
    return new GithubError(
      'O GitHub não encontrou isto (ou o token não o vê)',
      404,
    );
  return new GithubError(GITHUB_UNREACHABLE, response.status);
}

interface SendOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  // Devolve a resposta mesmo sem ser 2xx (a sonda das permissões)
  raw?: boolean;
}

async function send(
  token: string,
  url: string,
  options: SendOptions = {},
): Promise<Response> {
  // Só para a API do GitHub: um `Link` com outro endereço não leva o token
  if (!url.startsWith(`${API_URL}/`))
    throw new GithubError(GITHUB_UNREACHABLE, null);
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': API_VERSION,
        'User-Agent': 'IntriStock',
        ...(options.body !== undefined
          ? { 'Content-Type': 'application/json' }
          : {}),
      },
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GithubError(GITHUB_UNREACHABLE, null);
  }
  if (!response.ok && !options.raw) throw errorOf(response);
  return response;
}

const urlOf = (path: string, params: Record<string, string | number> = {}) => {
  const url = new URL(`${API_URL}${path}`);
  for (const [key, value] of Object.entries(params))
    url.searchParams.set(key, String(value));
  return url.toString();
};

/** Um pedido GET que devolve um objeto. */
export async function githubGet<T>(
  token: string,
  path: string,
  params?: Record<string, string | number>,
): Promise<T> {
  const response = await send(token, urlOf(path, params));
  try {
    return (await response.json()) as T;
  } catch {
    throw new GithubError(GITHUB_UNREACHABLE, response.status);
  }
}

/** Muda um objeto (o estado de uma issue) e devolve-o como o GitHub o deixou. */
export async function githubPatch<T>(
  token: string,
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await send(token, urlOf(path), { method: 'PATCH', body });
  try {
    return (await response.json()) as T;
  } catch {
    throw new GithubError(GITHUB_UNREACHABLE, response.status);
  }
}

/** Cria um objeto (uma issue, um comentário) e devolve-o como o GitHub o deixou. */
export async function githubPost<T>(
  token: string,
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await send(token, urlOf(path), { method: 'POST', body });
  try {
    return (await response.json()) as T;
  } catch {
    throw new GithubError(GITHUB_UNREACHABLE, response.status);
  }
}

/**
 * Um POST que não cria nada (um corpo que o GitHub recusa por estar incompleto): só o código
 * da resposta interessa — 422 quer dizer que o token chegou a poder escrever ali.
 */
export async function githubProbe(
  token: string,
  path: string,
  body: Record<string, unknown>,
): Promise<number> {
  const response = await send(token, urlOf(path), {
    method: 'POST',
    body,
    raw: true,
  });
  return response.status;
}

/**
 * Uma lista às páginas (100 de cada vez), pelo `Link`, uma página de cada vez: quem lê grava
 * cada uma antes de pedir a seguinte (nada fica todo em memória). Pára no fim da lista ou ao
 * fim de `maxPages` (por omissão `MAX_PAGES`); `next` diz se ainda havia mais.
 */
export async function* githubPages<T>(
  token: string,
  path: string,
  params: Record<string, string | number> = {},
  maxPages = MAX_PAGES,
): AsyncGenerator<{ rows: T[]; next: boolean }> {
  let url: string | null = urlOf(path, { per_page: 100, ...params });
  for (let page = 0; url && page < maxPages; page++) {
    const response = await send(token, url);
    let data: T[];
    try {
      data = (await response.json()) as T[];
    } catch {
      throw new GithubError(GITHUB_UNREACHABLE, response.status);
    }
    if (!Array.isArray(data))
      throw new GithubError(GITHUB_UNREACHABLE, response.status);
    url = nextLinkUrl(response.headers.get('link'));
    yield { rows: data, next: url !== null };
  }
}

/**
 * Uma lista inteira (até `MAX_PAGES` páginas). `stop` acaba mais cedo: vê cada página e diz
 * se já chega (as listas por data, do mais recente para trás).
 */
export async function githubList<T>(
  token: string,
  path: string,
  params: Record<string, string | number> = {},
  stop?: (page: T[]) => boolean,
): Promise<T[]> {
  const rows: T[] = [];
  for await (const page of githubPages<T>(token, path, params)) {
    rows.push(...page.rows);
    if (stop?.(page.rows)) break;
  }
  return rows;
}

export type GithubUser = {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
};

export type GithubRepo = {
  id: number;
  full_name: string;
  html_url: string;
  private: boolean;
  default_branch: string | null;
  description: string | null;
  archived?: boolean;
  // O que a conta pode no repositório (não diz o que o token fine-grained pode)
  permissions?: {
    admin?: boolean;
    maintain?: boolean;
    push?: boolean;
    triage?: boolean;
    pull?: boolean;
  };
};

export type GithubIssueRaw = {
  id: number;
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: string;
  created_at: string;
  updated_at: string;
  user: { login: string } | null;
  labels: ({ name?: string } | string)[];
  // Numa issue que é um PR (a lista das issues também os traz)
  pull_request?: { merged_at?: string | null } | null;
  draft?: boolean;
  closed_at?: string | null;
  state_reason?: string | null;
  assignees?: { login: string }[] | null;
  comments?: number;
};

export type GithubPullRaw = {
  id: number;
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: string;
  draft?: boolean;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  user: { login: string } | null;
  labels: { name?: string }[];
  head: { ref: string } | null;
  base: { ref: string } | null;
};

export const fetchGithubUser = (token: string) =>
  githubGet<GithubUser>(token, '/user');

export const fetchGithubRepo = (token: string, fullName: string) =>
  githubGet<GithubRepo>(
    token,
    `/repos/${fullName
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/')}`,
  );

/** Os repositórios a que o token chega (os dele, de colaborador e das organizações). */
export const fetchGithubRepos = (token: string) =>
  githubList<GithubRepo>(token, '/user/repos', {
    sort: 'full_name',
    affiliation: 'owner,collaborator,organization_member',
  });
