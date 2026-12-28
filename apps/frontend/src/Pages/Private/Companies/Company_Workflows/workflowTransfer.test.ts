import { describe, expect, it } from 'vitest';
import { EXPORT_FORMAT, buildExport, exportFileName, parseWorkflowImport } from './workflowTransfer';

const nodes = [
  { id: 't', type: 'trigger.manual', name: 'Manual', config: {}, x: 0, y: 0 },
  { id: 'a', type: 'flow.if', name: 'Se', config: { rules: [] }, x: 280, y: 0 },
];
const edges = [{ id: 't-out-a', from: 't', port: 'out', to: 'a' }];

describe('workflowTransfer', () => {
  it('exporta e volta a ler o mesmo desenho', () => {
    const exported = buildExport('Correr as regras', nodes, edges, { retentionDays: 30, onError: 'stop' });
    expect(exported.format).toBe(EXPORT_FORMAT);
    const parsed = parseWorkflowImport(JSON.stringify(exported));
    expect(parsed).toEqual({
      name: 'Correr as regras',
      graph: { nodes, edges },
      settings: { retentionDays: 30, onError: 'stop' },
    });
  });

  it('aceita os nós e as ligações no topo e limpa o que não vale', () => {
    const parsed = parseWorkflowImport(
      JSON.stringify({
        nodes: [...nodes, { id: 'a', type: 'repetido' }, { type: 'sem-id' }, { id: 'b', type: 'x' }],
        edges: [
          { from: 't', to: 'a' },
          { from: 't', to: 'a', port: 'out' },
          { from: 'a', to: 'nada' },
          { from: 'b', to: 'b' },
        ],
      }),
    );
    expect(parsed?.name).toBe('Workflow');
    expect(parsed?.graph.nodes.map((node) => node.id)).toEqual(['t', 'a', 'b']);
    expect(parsed?.graph.nodes[2]).toMatchObject({ name: 'x', config: {}, x: 1120, y: 0 });
    expect(parsed?.graph.edges).toEqual([{ id: 't-out-a', from: 't', port: 'out', to: 'a' }]);
    expect(parsed?.settings).toBeUndefined();
  });

  it('recusa o que não é um workflow', () => {
    expect(parseWorkflowImport('não é json')).toBeNull();
    expect(parseWorkflowImport('[]')).toBeNull();
    expect(parseWorkflowImport('{"name":"x"}')).toBeNull();
    expect(parseWorkflowImport('{"nodes":[{"type":"x"}]}')).toBeNull();
  });

  it('faz um nome de ficheiro sem acentos', () => {
    expect(exportFileName('Correr às regras do Gmail!')).toBe('correr-as-regras-do-gmail.json');
    expect(exportFileName('   ')).toBe('workflow.json');
  });
});
