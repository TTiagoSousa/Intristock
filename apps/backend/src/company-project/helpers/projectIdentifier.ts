const plain = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '');
const clean = (value: string) =>
  plain(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

/**
 * O prefixo das tarefas de um projeto: o escolhido (só letras e números, até 6) ou
 * as iniciais do nome ("Loja online da empresa" → "LOE"; "Atualizações" → "ATU").
 */
export function projectIdentifier(
  name: string,
  wanted?: string | null,
): string {
  const own = clean(wanted ?? '').slice(0, 6);
  if (own) return own;
  // "da", "de", "do"… não contam para as iniciais
  const words = plain(name)
    .split(/[^a-z0-9]+/i)
    .filter((word) => word.length > 2 || /\d/.test(word));
  const initials = clean(words.map((word) => word[0]).join(''));
  if (initials.length >= 2) return initials.slice(0, 6);
  return clean(name).slice(0, 3) || 'TAR';
}
