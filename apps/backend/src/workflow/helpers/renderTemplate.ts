import { resolveToken } from './template/resolveToken';
import { tokenPattern } from './template/tokenPattern';
import { tokenValue } from './template/tokenValue';
import { valueText } from './template/valueText';

/** O valor de um caminho (`issue.title`) dentro dos dados (indefinido se não existir). */
export const valueAt = (data: Record<string, unknown>, path: string) =>
  resolveToken(data, path);

/**
 * Troca as fichas pelos valores: o que o gatilho trouxe (`trigger`, `issue`, `pr`, `item`,
 * `task`, `externalId`, os campos dos dados de uma execução à mão) e o que cada nó deu
 * (pelo id do nó), com os filtros (`count`, `join`, `default`, `json`, `date`, `first`,
 * `upper`, `lower`). Uma que não existe fica vazia; as listas de textos ficam separadas
 * por vírgulas e o resto em JSON.
 */
export function renderTemplate(
  template: unknown,
  data: Record<string, unknown>,
): string {
  if (typeof template !== 'string') return '';
  return template.replace(tokenPattern(), (_, path: string, filters: string) =>
    valueText(tokenValue(data, path, filters)),
  );
}
