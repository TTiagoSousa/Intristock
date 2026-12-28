/**
 * Uma ficha: `{{issue.title}}`, `{{ n3.items | count }}`, `{{n2.data | date: "dd/MM"}}`.
 * O caminho tem partes separadas por pontos (letras com acentos, números, `_` e `-`);
 * depois, os filtros. Cria-se uma nova a cada uso (a flag `g` guarda onde ia).
 */
export const tokenPattern = () =>
  /\{\{\s*([\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*)((?:\s*\|\s*[a-z]+(?:\s*:\s*(?:"[^"]*"|'[^']*'))?)*)\s*\}\}/gu;
