/**
 * O endereço para onde o Google volta depois do consentimento: uma página da própria app
 * (`/Google/callback`), que passa o código ao backend com a sessão de quem ligou. Assim o
 * mesmo endereço serve em desenvolvimento e na VM, sem saber onde está o backend.
 * É o primeiro `FRONTEND_URL` (pode ter vários, separados por vírgulas).
 */
export function googleRedirectUri(): string {
  const base = (process.env.FRONTEND_URL ?? '')
    .split(',')
    .map((url) => url.trim())
    .find(Boolean);
  return `${(base ?? 'http://localhost:5173').replace(/\/+$/, '')}/Google/callback`;
}
