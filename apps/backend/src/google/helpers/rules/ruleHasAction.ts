/**
 * Se a regra faz alguma coisa aos emails que apanha. «Parar aqui» conta: deixa uns emails
 * de fora das seguintes. Uma regra sem nada disto corria sem erro e não mudava nenhum email.
 */
export function ruleHasAction(rule: {
  markAsRead?: boolean | null;
  markAsImportant?: boolean | null;
  markAsStarred?: boolean | null;
  stopProcessing?: boolean | null;
  removeFromInbox?: boolean | null;
  starredExpiresAfterDays?: number | null;
  importantExpiresAfterDays?: number | null;
  importantExpiresOnStar?: boolean | null;
  labelPaths?: { path: string }[] | null;
}): boolean {
  return Boolean(
    rule.markAsRead ||
    rule.markAsImportant ||
    rule.markAsStarred ||
    rule.stopProcessing ||
    rule.removeFromInbox ||
    rule.starredExpiresAfterDays != null ||
    rule.importantExpiresAfterDays != null ||
    rule.importantExpiresOnStar ||
    rule.labelPaths?.some((entry) => entry.path.trim()),
  );
}
