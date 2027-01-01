import { ConfigField, NodeContext } from './nodeTypes';

/** Usar as apps ligadas nos workflows (`apps.use`): tanto os passos que leem como os que mudam. */
export const GOOGLE_READ = ['apps.use'];
export const GOOGLE_WRITE = ['apps.use'];

/** O campo da conta Google de um passo. */
export const googleAccountField = (
  kind: 'gmail' | 'drive' | 'tasks',
): ConfigField => ({
  key: 'connectionId',
  kind: 'googleAccount',
  googleKind: kind,
  required: true,
});

/** O token da conta escolhida no passo (a conta tem de ser desta empresa e desta app). */
export async function googleToken(
  ctx: NodeContext,
  kind: 'gmail' | 'drive' | 'tasks',
): Promise<string> {
  if (!ctx.deps.google)
    throw new Error('As contas Google não estão disponíveis');
  const connectionId = ctx.config.connectionId;
  if (typeof connectionId !== 'string' || !connectionId)
    throw new Error('O passo não tem conta Google escolhida');
  ctx.signal.throwIfAborted();
  return ctx.deps.google.accessToken(ctx.companyId, connectionId, kind);
}

/** O id de um campo com fichas (vazio: falha com a mensagem). */
export function requiredId(ctx: NodeContext, key: string, what: string) {
  const value = ctx.render(ctx.config[key]).trim();
  if (!value) throw new Error(`Falta ${what}`);
  return value;
}
