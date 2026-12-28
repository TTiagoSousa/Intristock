import { renderTemplate } from '../renderTemplate';
import { tokenPattern } from './tokenPattern';
import { tokenValue } from './tokenValue';

/**
 * Como o `renderTemplate`, mas um campo que é só uma ficha (`{{n2.items}}`) dá o valor
 * como está (uma lista, um número, um objeto), não o texto dele. O que não é texto
 * (um número, um sim/não) fica como está.
 */
export function renderValue(
  template: unknown,
  data: Record<string, unknown>,
): unknown {
  if (typeof template !== 'string') return template;
  const whole = new RegExp(`^\\s*${tokenPattern().source}\\s*$`, 'u').exec(
    template,
  );
  if (whole) return tokenValue(data, whole[1], whole[2]);
  return renderTemplate(template, data);
}
