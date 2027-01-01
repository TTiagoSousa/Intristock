import { GoogleKind, GOOGLE_SCOPES } from '../googleKinds';
import { GOOGLE_TIMEOUT_MS } from './googleFetch';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

export interface GoogleClientConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/**
 * O Google retirou o acesso (invalid_grant): o refresh token foi revogado ou expirou — numa
 * app OAuth em modo «Testing» acontece de 7 em 7 dias. Só se resolve voltando a ligar.
 */
export class GoogleAccessRevokedError extends Error {
  constructor() {
    super(
      'O Google retirou o acesso a esta conta (revogado ou expirado). Volta a ligá-la nas Apps ligadas.',
    );
    this.name = 'GoogleAccessRevokedError';
  }
}

/** O endereço do consentimento: offline (dá o refresh token) e sempre a pedir (para o dar outra vez). */
export function buildGoogleConsentUrl(
  config: GoogleClientConfig,
  kind: GoogleKind,
  state: string,
): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'false',
    scope: GOOGLE_SCOPES[kind].join(' '),
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export interface GoogleTokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
}

async function tokenRequest(body: Record<string, string>) {
  return fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
  });
}

export async function exchangeGoogleCode(
  config: GoogleClientConfig,
  code: string,
): Promise<GoogleTokens> {
  const response = await tokenRequest({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: 'authorization_code',
    code,
  });
  if (!response.ok)
    throw new Error(`O Google não trocou o código: ${response.status}`);
  return (await response.json()) as GoogleTokens;
}

export async function refreshGoogleAccessToken(
  config: GoogleClientConfig,
  refreshToken: string,
): Promise<GoogleTokens> {
  const response = await tokenRequest({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    if (body.error === 'invalid_grant') throw new GoogleAccessRevokedError();
    throw new Error(
      `O Google não renovou o acesso: ${response.status}${body.error ? ` (${body.error})` : ''}`,
    );
  }
  return (await response.json()) as GoogleTokens;
}

export async function fetchGoogleEmail(accessToken: string): Promise<string> {
  const response = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`O Google não deu o email da conta: ${response.status}`);
  const data = (await response.json()) as { email?: string };
  if (!data.email) throw new Error('O Google não deu o email da conta');
  return data.email.toLowerCase();
}

/** Tira o acesso do token no Google (ao desligar). Uma falha não impede desligar. */
export async function revokeGoogleToken(token: string): Promise<void> {
  await fetch(GOOGLE_REVOKE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }),
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
  }).catch(() => undefined);
}
