import { softwareSlug } from './softwareSlug';

describe('softwareSlug', () => {
  const free = () => Promise.resolve(false);

  it('tira acentos, maiúsculas e símbolos', async () => {
    expect(await softwareSlug('Gestão de Stock — App!', free)).toBe(
      'gestao-de-stock-app',
    );
  });

  it('sem letras nem números fica "software"', async () => {
    expect(await softwareSlug('***', free)).toBe('software');
  });

  it('acrescenta um contador quando o slug já existe', async () => {
    const taken = new Set(['app', 'app-2']);
    expect(
      await softwareSlug('App', (slug) => Promise.resolve(taken.has(slug))),
    ).toBe('app-3');
  });

  it('não dá os caminhos do módulo («todos» é a lista)', async () => {
    expect(await softwareSlug('Todos', free)).toBe('todos-2');
  });
});
