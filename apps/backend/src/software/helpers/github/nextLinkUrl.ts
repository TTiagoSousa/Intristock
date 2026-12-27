/**
 * O endereço da página seguinte no cabeçalho `Link` do GitHub
 * (`<https://api.github.com/...&page=2>; rel="next", <...>; rel="last"`), ou nulo na última.
 */
export function nextLinkUrl(link: string | null | undefined): string | null {
  if (!link) return null;
  for (const part of link.split(',')) {
    const match = part.match(/<([^>]+)>\s*;\s*(.+)/);
    if (!match) continue;
    const rels = match[2].match(/rel="([^"]+)"/)?.[1]?.split(/\s+/) ?? [];
    if (rels.includes('next')) return match[1];
  }
  return null;
}
