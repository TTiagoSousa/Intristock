/**
 * A pesquisa dos emails que a regra tira da caixa de entrada nesta volta. O `older_than:`
 * do Gmail só conta dias, por isso os minutos vão com `before:<segundos epoch>`. Com
 * `in:inbox`, um email já arquivado não volta a contar.
 */
export function inboxRetentionQuery(
  rule: {
    removeFromInboxAfterDays: number | null;
    removeFromInboxAfterMinutes: number | null;
    removeOnlyIfRead: boolean;
  },
  now = new Date(),
) {
  let query = 'in:inbox';
  if (rule.removeFromInboxAfterMinutes != null) {
    const cutoff = Math.floor(
      (now.getTime() - rule.removeFromInboxAfterMinutes * 60_000) / 1000,
    );
    query += ` before:${cutoff}`;
  } else if (rule.removeFromInboxAfterDays != null) {
    query += ` older_than:${rule.removeFromInboxAfterDays}d`;
  }
  if (rule.removeOnlyIfRead) query += ' is:read';
  return query;
}
