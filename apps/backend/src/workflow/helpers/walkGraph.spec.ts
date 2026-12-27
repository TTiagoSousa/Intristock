import { WorkflowGraph } from '../workflow.types';
import {
  advancePending,
  hasCycle,
  isPortConnected,
  nextNodes,
  nextRunnable,
} from './walkGraph';

const node = (id: string, type = 'condition') => ({
  id,
  type,
  name: id,
  config: {},
  x: 0,
  y: 0,
});
const edge = (from: string, port: string, to: string) => ({
  id: `${from}-${port}-${to}`,
  from,
  port,
  to,
});

// gatilho → condição → (sim) criar / (não) comentar; criar (erro) → avisar; criar e comentar → fim
const graph: WorkflowGraph = {
  nodes: [
    node('t', 'trigger.manual'),
    node('c'),
    node('create'),
    node('comment'),
    node('warn'),
    node('end'),
  ],
  edges: [
    edge('t', 'out', 'c'),
    edge('c', 'yes', 'create'),
    edge('c', 'no', 'comment'),
    edge('create', 'error', 'warn'),
    edge('create', 'out', 'end'),
    edge('comment', 'out', 'end'),
  ],
};

describe('walkGraph', () => {
  it('segue só a porta por onde o nó saiu', () => {
    expect(nextNodes(graph, 'c', 'yes')).toEqual(['create']);
    expect(nextNodes(graph, 'c', 'no')).toEqual(['comment']);
    expect(nextNodes(graph, 'create', 'error')).toEqual(['warn']);
    expect(nextNodes(graph, 'warn', 'out')).toEqual([]);
  });

  it('sabe se a porta de erro está ligada', () => {
    expect(isPortConnected(graph, 'create', 'error')).toBe(true);
    expect(isPortConnected(graph, 'comment', 'error')).toBe(false);
  });

  it('avança a fila pelo ramo escolhido, sem repetir', () => {
    const done = new Set(['t', 'c']);
    expect(advancePending(graph, ['c'], done, 'c', 'yes')).toEqual(['create']);
    expect(advancePending(graph, ['c'], done, 'c', 'no')).toEqual(['comment']);
    // Um erro sem porta ligada não segue
    expect(advancePending(graph, ['comment'], done, 'comment', null)).toEqual(
      [],
    );
    // O que já está na fila não entra outra vez
    expect(
      advancePending(graph, ['create', 'end'], done, 'create', 'out'),
    ).toEqual(['end']);
  });

  it('a junção espera pelos pais que ainda podem correr', () => {
    const join: WorkflowGraph = {
      nodes: [node('t'), node('a'), node('b'), node('j')],
      edges: [
        edge('t', 'out', 'a'),
        edge('t', 'out', 'b'),
        edge('a', 'out', 'j'),
        edge('b', 'out', 'j'),
      ],
    };
    // O `j` entrou pelo `a`, mas o `b` ainda está na fila: corre primeiro o `b`
    expect(nextRunnable(join, ['j', 'b'], new Set(['t', 'a']))).toBe('b');
    expect(nextRunnable(join, ['j'], new Set(['t', 'a', 'b']))).toBe('j');
  });

  it('vê os ciclos', () => {
    expect(hasCycle(graph)).toBe(false);
    expect(
      hasCycle({
        nodes: [node('a'), node('b')],
        edges: [edge('a', 'out', 'b'), edge('b', 'out', 'a')],
      }),
    ).toBe(true);
  });
});
