import { describe, expect, it } from 'vitest';
import type { Node_Type, Workflow_Node } from '../../../../Hooks/Workflows/workflowTypes';
import {
  EMPTY_HISTORY,
  LAYOUT_COLUMN,
  LAYOUT_ROW,
  ancestorsOf,
  autoLayout,
  freeSpot,
  keepValidEdges,
  nodePorts,
  pushHistory,
  redoHistory,
  undoHistory,
} from './workflowGraph';

const node = (id: string, type = 'flow.if', x = 0, y = 0): Workflow_Node => ({ id, type, name: id, config: {}, x, y });
const edge = (from: string, to: string, port = 'out') => ({ id: `${from}-${port}-${to}`, from, port, to });

const switchType: Node_Type = {
  type: 'flow.switch',
  category: 'flow',
  app: 'core',
  ports: ['default'],
  errorPort: true,
  portsFrom: 'cases',
  trigger: null,
  config: [],
};

describe('nodePorts', () => {
  it('põe as portas da lista da configuração antes das do tipo, sem repetir nem a de erro', () => {
    const item = { config: { cases: [{ port: 'urgente' }, { port: 'baixa' }, { port: 'urgente' }, 'error', ' x '] } };
    expect(nodePorts(item, switchType)).toEqual(['urgente', 'baixa', 'x', 'default']);
  });

  it('sem tipo, só a saída normal', () => {
    expect(nodePorts({ config: {} }, undefined)).toEqual(['out']);
  });

  it('tira as ligações das portas que deixaram de existir, menos a de erro', () => {
    const a = node('a');
    const edges = [edge('a', 'b', 'velha'), edge('a', 'c', 'error'), edge('a', 'd', 'default'), edge('x', 'a', 'out')];
    expect(keepValidEdges(a, ['default'], edges).map((item) => item.to)).toEqual(['c', 'd', 'a']);
  });
});

describe('autoLayout', () => {
  it('põe cada passo na coluna da profundidade e centra as colunas', () => {
    const nodes = [node('t', 'trigger.manual', 500, 500), node('a', 'x', 0, 10), node('b', 'x', 0, 20), node('c')];
    const edges = [edge('t', 'a'), edge('t', 'b'), edge('a', 'c'), edge('b', 'c')];
    const placed = Object.fromEntries(autoLayout(nodes, edges).map((item) => [item.id, item]));
    expect(placed.t).toMatchObject({ x: 0, y: 0 });
    expect(placed.a).toMatchObject({ x: LAYOUT_COLUMN, y: -LAYOUT_ROW / 2 });
    expect(placed.b).toMatchObject({ x: LAYOUT_COLUMN, y: LAYOUT_ROW / 2 });
    expect(placed.c).toMatchObject({ x: LAYOUT_COLUMN * 2, y: 0 });
  });

  it('usa o caminho mais comprido e manda os soltos para a última coluna', () => {
    const nodes = [node('t', 'trigger.manual'), node('a'), node('b'), node('solto')];
    const edges = [edge('t', 'a'), edge('a', 'b'), edge('t', 'b')];
    const placed = Object.fromEntries(autoLayout(nodes, edges).map((item) => [item.id, item]));
    expect(placed.b.x).toBe(LAYOUT_COLUMN * 2);
    expect(placed.solto.x).toBe(LAYOUT_COLUMN * 3);
  });

  it('não encrava com um ciclo importado', () => {
    const nodes = [node('t', 'trigger.manual'), node('a'), node('b')];
    const edges = [edge('t', 'a'), edge('a', 'b'), edge('b', 'a')];
    expect(autoLayout(nodes, edges)).toHaveLength(3);
  });
});

describe('histórico', () => {
  const one = { nodes: [node('a')], edges: [] };
  const two = { nodes: [node('a'), node('b')], edges: [] };
  const three = { nodes: [node('a'), node('b'), node('c')], edges: [] };

  it('desfaz e refaz pela ordem', () => {
    let history = pushHistory(EMPTY_HISTORY, one);
    history = pushHistory(history, two);
    const undone = undoHistory(history, three)!;
    expect(undone.graph).toBe(two);
    const undoneAgain = undoHistory(undone.history, undone.graph)!;
    expect(undoneAgain.graph).toBe(one);
    const redone = redoHistory(undoneAgain.history, undoneAgain.graph)!;
    expect(redone.graph).toBe(two);
    expect(redoHistory(redone.history, redone.graph)!.graph).toBe(three);
  });

  it('uma mudança nova apaga o refazer e o histórico tem limite', () => {
    const undone = undoHistory(pushHistory(EMPTY_HISTORY, one), two)!;
    expect(pushHistory(undone.history, one).future).toEqual([]);
    let history = EMPTY_HISTORY;
    for (let index = 0; index < 5; index += 1) history = pushHistory(history, one, 3);
    expect(history.past).toHaveLength(3);
    expect(undoHistory(EMPTY_HISTORY, one)).toBeNull();
    expect(redoHistory(EMPTY_HISTORY, one)).toBeNull();
  });
});

describe('passos novos e dados a montante', () => {
  it('procura um sítio livre por baixo', () => {
    expect(freeSpot(0, 0, [node('a', 'x', 0, 0)])).toEqual({ x: 0, y: 110 });
    expect(freeSpot(600, 0, [node('a', 'x', 0, 0)])).toEqual({ x: 600, y: 0 });
  });

  it('dá os passos a montante, do mais perto para o mais longe', () => {
    const nodes = [node('t'), node('a'), node('b'), node('c')];
    const edges = [edge('t', 'a'), edge('a', 'b'), edge('c', 'b', 'error')];
    expect(ancestorsOf('b', nodes, edges).map((item) => item.id)).toEqual(['a', 'c', 't']);
  });
});
