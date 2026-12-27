import { describe, expect, it } from 'vitest';
import { canConnect, defaultConfig, newNodeId, portPoint, NODE_HEIGHT, NODE_WIDTH } from './workflowFormat';

const node = (id: string, type = 'condition') => ({ id, type, name: id, config: {}, x: 0, y: 0 });

describe('workflowFormat', () => {
  it('não liga a si próprio, ao gatilho, repetido nem em ciclo', () => {
    const nodes = [node('t', 'trigger.manual'), node('a'), node('b')];
    const edges = [
      { id: '1', from: 't', port: 'out', to: 'a' },
      { id: '2', from: 'a', port: 'yes', to: 'b' },
    ];
    expect(canConnect(nodes, edges, 'a', 'no', 'b')).toBe(true);
    expect(canConnect(nodes, edges, 'a', 'yes', 'b')).toBe(false);
    expect(canConnect(nodes, edges, 'a', 'out', 'a')).toBe(false);
    expect(canConnect(nodes, edges, 'a', 'out', 't')).toBe(false);
    expect(canConnect(nodes, edges, 'b', 'out', 'a')).toBe(false);
  });

  it('dá ids novos e os valores por omissão', () => {
    expect(newNodeId([node('n1'), node('n2')])).toBe('n3');
    expect(newNodeId([node('n2')])).toBe('n3');
    expect(
      defaultConfig({
        type: 'x',
        category: 'logic',
        app: 'core',
        ports: ['out'],
        errorPort: true,
        trigger: null,
        config: [
          { key: 'a', kind: 'text', default: 'v' },
          { key: 'b', kind: 'text' },
        ],
      }),
    ).toEqual({ a: 'v' });
  });

  it('põe a porta de erro em baixo e as outras à direita', () => {
    const at = { ...node('a'), x: 10, y: 20 };
    expect(portPoint(at, undefined, 'error')).toEqual({ x: 10 + NODE_WIDTH / 2, y: 20 + NODE_HEIGHT });
    expect(portPoint(at, undefined, 'out')).toEqual({ x: 10 + NODE_WIDTH, y: 20 + NODE_HEIGHT / 2 });
  });
});
