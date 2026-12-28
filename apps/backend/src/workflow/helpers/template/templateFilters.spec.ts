import { renderTemplate } from '../renderTemplate';
import { renderValue } from './renderValue';
import { templateFilter } from './templateFilter';

const data = {
  n2: {
    items: [{ id: 1 }, { id: 2 }, { id: 3 }],
    labels: ['bug', 'ui'],
    empty: [],
  },
  issue: { title: 'Erro no login', createdAt: '2026-07-01T09:30:00Z' },
  Cliente: { Nome: 'Ana' },
};

describe('fichas com filtros', () => {
  it('conta, junta, dá o primeiro e muda as letras', () => {
    expect(renderTemplate('{{n2.items | count}} itens', data)).toBe('3 itens');
    expect(renderTemplate('{{n2.labels | join: " / "}}', data)).toBe(
      'bug / ui',
    );
    expect(renderTemplate('{{n2.labels | first | upper}}', data)).toBe('BUG');
    expect(renderTemplate('{{issue.title | lower}}', data)).toBe(
      'erro no login',
    );
  });

  it('o default só entra quando está vazio', () => {
    expect(renderTemplate('{{n2.empty | default: "nada"}}', data)).toBe('nada');
    expect(renderTemplate('{{n2.falta | default: "nada"}}', data)).toBe('nada');
    expect(renderTemplate('{{issue.title | default: "nada"}}', data)).toBe(
      'Erro no login',
    );
  });

  it('as datas à hora de Lisboa', () => {
    // 1 de julho: hora de verão (UTC+1)
    expect(renderTemplate('{{issue.createdAt | date}}', data)).toBe(
      '01/07/2026 10:30',
    );
  });

  it('o json e um filtro que não existe', () => {
    expect(templateFilter(['a'], 'json')).toBe('["a"]');
    expect(templateFilter('x', 'nao_existe')).toBe('x');
  });

  it('os índices das listas e as chaves sem acentos nem maiúsculas', () => {
    expect(renderTemplate('{{n2.items.1.id}}', data)).toBe('2');
    expect(renderTemplate('{{cliente.nome}}', data)).toBe('Ana');
  });

  it('uma ficha sozinha dá o valor como está (uma lista continua lista)', () => {
    expect(renderValue('{{n2.labels}}', data)).toEqual(['bug', 'ui']);
    expect(renderValue('{{n2.items | count}}', data)).toBe(3);
    expect(renderValue('Total: {{n2.items | count}}', data)).toBe('Total: 3');
  });

  it('nunca lê do protótipo', () => {
    expect(renderTemplate('{{issue.constructor}}', data)).toBe('');
    expect(renderTemplate('{{__proto__}}', data)).toBe('');
  });
});
