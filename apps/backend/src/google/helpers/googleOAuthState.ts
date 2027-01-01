/** A audience do `state` do consentimento. */
export const GOOGLE_STATE_AUDIENCE = 'google-oauth-state';

/**
 * O `state` assina-se com um segredo derivado do da sessão: assim nunca passa por um token
 * de sessão (nem o contrário).
 */
export function googleStateSecret(): string {
  return `${process.env.JWT_USER_SECRET ?? ''}:${GOOGLE_STATE_AUDIENCE}`;
}

export interface GoogleOAuthState {
  userId: string;
  companyId: string;
  kind: string;
}
