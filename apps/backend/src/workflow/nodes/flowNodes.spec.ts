import { NodeContext, NodeDeps } from './nodeTypes';
import { flowSwitch } from './flowSwitch';
import { flowFilter } from './flowFilter';
import { flowForEach } from './flowForEach';
import { matchCategory } from './aiClassify';
import { parseJsonObject } from './aiExtract';
import { portsOf } from './nodeRegistry';
import { renderTemplate } from '../helpers/renderTemplate';

const ctx = (
  config: Record<string, unknown>,
  data: Record<string, unknown> = {},
): NodeContext => ({
  node: { id: 'n', type: 'x', name: 'n', config, x: 0, y: 0 },
  config,
  data,
  render: (template) => renderTemplate(template, data),
  companyId: 'c',
  workflowId: 'w',
  runId: 'r',
  originRunId: 'r',
  signal: new AbortController().signal,
  deps: {} as NodeDeps,
  actorId: 'u',
  simulate: false,
  callChain: [],
  graph: { nodes: [], edges: [] },
});

describe('nós do fluxo', () => {
  const cases = [
    {
      port: 'alta',
      match: 'all',
      rules: [{ left: '{{valor}}', operator: 'gte', right: '1000' }],
    },
    {
      port: 'media',
      match: 'all',
      rules: [{ left: '{{valor}}', operator: 'gte', right: '100' }],
    },
  ];

  it('o switch segue pelo primeiro caso que bate, senão por other', async () => {
    expect((await flowSwitch.run(ctx({ cases }, { valor: 1500 }))).port).toBe(
      'alta',
    );
    expect((await flowSwitch.run(ctx({ cases }, { valor: 150 }))).port).toBe(
      'media',
    );
    expect((await flowSwitch.run(ctx({ cases }, { valor: 5 }))).port).toBe(
      'other',
    );
  });

  it('as portas de um switch: os casos, other e a de erro', () => {
    expect(portsOf('flow.switch', { cases })).toEqual([
      'alta',
      'media',
      'other',
      'error',
    ]);
  });

  it('o filtro deixa os itens que batem (o item em {{item}})', async () => {
    const result = await flowFilter.run(
      ctx(
        {
          items: '{{lista}}',
          rules: {
            match: 'all',
            rules: [{ left: '{{item.v}}', operator: 'gt', right: '1' }],
          },
        },
        { lista: [{ v: 1 }, { v: 2 }, { v: 3 }] },
      ),
    );
    expect(result.port).toBe('out');
    expect(result.output).toMatchObject({
      items: [{ v: 2 }, { v: 3 }],
      count: 2,
    });
  });

  it('o «Para cada» pede uma execução por item; sem itens segue logo', async () => {
    const result = await flowForEach.run(
      ctx({ items: '{{lista}}' }, { lista: ['a', 'b'] }),
    );
    expect(result.children?.items).toEqual(['a', 'b']);
    const empty = await flowForEach.run(
      ctx({ items: '{{lista}}' }, { lista: [] }),
    );
    expect(empty.children).toBeUndefined();
    expect(empty.port).toBe('out');
    const many = ctx(
      { items: '{{lista}}' },
      { lista: Array.from({ length: 101 }, (_, i) => i) },
    );
    await expect(
      Promise.resolve().then(() => flowForEach.run(many)),
    ).rejects.toThrow('no máximo 100');
  });
});

describe('respostas da IA', () => {
  it('a categoria sem aspas, maiúsculas nem acentos', () => {
    expect(matchCategory('"Faturação."', ['Suporte', 'Faturacao'])).toBe(
      'Faturacao',
    );
    expect(matchCategory('outra coisa', ['Suporte'])).toBeNull();
  });

  it('o JSON no meio do texto', () => {
    expect(
      parseJsonObject('Aqui está: {"nome": "Ana", "nif": 123} obrigado'),
    ).toEqual({
      nome: 'Ana',
      nif: 123,
    });
    expect(parseJsonObject('sem json')).toBeNull();
  });
});
