/** A chave de uma tarefa: "APP-12". */
export const taskKey = (identifier: string, number: number) =>
  `${identifier || 'TAR'}-${number}`;

/** "app-12" → { identifier: 'APP', number: 12 }; outra coisa → null. */
export function parseTaskKey(
  value: string,
): { identifier: string; number: number } | null {
  const match = /^\s*([a-z0-9]+)-(\d+)\s*$/i.exec(value);
  if (!match) return null;
  return { identifier: match[1].toUpperCase(), number: Number(match[2]) };
}
