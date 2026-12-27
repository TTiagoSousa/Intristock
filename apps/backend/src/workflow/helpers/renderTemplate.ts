/** Uma ficha: `{{issue.title}}`, `{{ item.labels }}`, `{{n3.taskId}}` (pontos para dentro). */
const TOKEN = /\{\{\s*([\w-]+(?:\.[\w-]+)*)\s*\}\}/g;

const valueText = (value: unknown): string => {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (Array.isArray(value) && value.every((item) => typeof item === 'string'))
    return value.join(', ');
  return JSON.stringify(value);
};

/** O valor de um caminho (`issue.title`) dentro dos dados (indefinido se não existir). */
export function valueAt(data: Record<string, unknown>, path: string): unknown {
  let value: unknown = data;
  for (const key of path.split('.')) {
    if (!value || typeof value !== 'object') return undefined;
    if (!Object.prototype.hasOwnProperty.call(value, key)) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/**
 * Troca as fichas pelos valores: o que o gatilho trouxe (`issue`, `pr`, `item`,
 * `repository`, `externalId`) e o que cada nó deu (pelo id do nó). Uma que não existe
 * fica vazia; as listas de textos ficam separadas por vírgulas e o resto em JSON.
 */
export function renderTemplate(
  template: unknown,
  data: Record<string, unknown>,
): string {
  if (typeof template !== 'string') return '';
  return template.replace(TOKEN, (_, path: string) =>
    valueText(valueAt(data, path)),
  );
}
