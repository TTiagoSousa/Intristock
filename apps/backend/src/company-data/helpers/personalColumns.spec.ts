import { ForbiddenException } from '@nestjs/common';
import { assertColumns } from './assertColumns';
import { assertConnectionMapping } from './connections/saveDataConnection';
import { DataColumn } from './dataTypes';

const column = (key: string, personal: boolean): DataColumn => ({ key, label: key, type: 'text', personal, hidden: false, sourceHeader: null });

describe('colunas pessoais sem data.personal', () => {
  const current = [column('nome', false), column('email', true)];

  it('não muda o «pessoal» das colunas que já há, nem tirando-a e pondo-a com a mesma chave', () => {
    const input = [
      { key: 'nome', label: 'nome', type: 'text', personal: false },
      { key: 'email', label: 'email', type: 'text', personal: false },
    ];
    expect(() => assertColumns(input, current, false)).toThrow(ForbiddenException);
    expect(() => assertColumns([input[0], { key: 'email', label: 'Outro', type: 'email', personal: false }], current, false)).toThrow(ForbiddenException);
    expect(() => assertColumns([{ ...input[0], personal: true }, { ...input[1], personal: true }], current, false)).toThrow(ForbiddenException);
    // Quem vê muda à vontade; sem mudar o «pessoal», também quem não vê
    expect(assertColumns(input, current, true).map((c) => c.personal)).toEqual([false, false]);
    expect(assertColumns([input[0], { ...input[1], personal: true }, { label: 'Nova', type: 'text' }], current, false).map((c) => c.personal)).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('um campo pessoal da Shopify só vai para uma coluna pessoal', () => {
    const table = { columns: [column('encomenda', false), column('mail', false), column('contacto', true)], keyColumn: 'encomenda' };
    expect(() => assertConnectionMapping({ name: 'encomenda', email: 'mail' }, table, false)).toThrow(ForbiddenException);
    expect(assertConnectionMapping({ name: 'encomenda', email: 'contacto', totalPrice: 'mail' }, table, false)).toEqual({
      name: 'encomenda',
      email: 'contacto',
      totalPrice: 'mail',
    });
    expect(assertConnectionMapping({ name: 'encomenda', email: 'mail' }, table, true)).toEqual({ name: 'encomenda', email: 'mail' });
  });
});
