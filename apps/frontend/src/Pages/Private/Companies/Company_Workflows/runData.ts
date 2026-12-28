// Os dados do «Correr com dados» e do «Simular com dados»: um objeto JSON, ou os
// pares campo/valor (os números, o sim/não e o JSON de um valor ficam como tal).

/** Um objeto JSON (vazio vale `{}`); uma lista, um texto ou JSON inválido não valem. */
export const parseRunData = (text: string): Record<string, unknown> | null => {
  if (!text.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

const valueOf = (raw: string): unknown => {
  const text = raw.trim();
  if (!text) return '';
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  if (text === 'true' || text === 'false') return text === 'true';
  if (/^[[{]/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {
      return raw;
    }
  }
  return raw;
};

/** Os pares num objeto (sem os de campo vazio); um campo repetido não vale. */
export const pairsToData = (pairs: { key: string; value: string }[]): Record<string, unknown> | null => {
  const data: Record<string, unknown> = {};
  for (const pair of pairs) {
    const key = pair.key.trim();
    if (!key) continue;
    if (key in data) return null;
    data[key] = valueOf(pair.value);
  }
  return data;
};
