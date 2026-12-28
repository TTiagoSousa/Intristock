import { NodeDeps } from '../nodes/nodeTypes';
import { WorkflowGraph } from '../workflow.types';
import { simulateGraph } from './simulateGraph';

const node = (
  id: string,
  type: string,
  config: Record<string, unknown> = {},
) => ({
  id,
  type,
  name: id,
  config,
  x: 0,
  y: 0,
});
const edge = (from: string, port: string, to: string) => ({
  id: `${from}-${port}-${to}`,
  from,
  port,
  to,
});

const deps = (): NodeDeps => ({
  tasks: {
    createTaskFromAutomation: jest.fn(),
    moveTaskByExternalId: jest.fn(),
    addAutomationComment: jest.fn(),
    findTaskByExternalId: jest.fn(),
  },
  findProject: () => Promise.resolve({ companyId: 'c', archivedAt: null }),
});

const input = { companyId: 'c', workflowId: 'w', actorId: 'u' };

describe('simular um workflow', () => {
  const graph: WorkflowGraph = {
    nodes: [
      node('t', 'trigger.manual'),
      node('if', 'flow.if', {
        rules: {
          match: 'all',
          rules: [{ left: '{{valor}}', operator: 'gt', right: '100' }],
        },
      }),
      node('task', 'project.create_task', {
        projectId: 'p',
        title: 'Grande: {{valor}}',
      }),
      node('wait', 'flow.wait', {
        mode: 'duration',
        duration: { amount: 3, unit: 'days' },
      }),
      node('end', 'flow.set', { fields: [{ key: 'fim', value: 'sim' }] }),
    ],
    edges: [
      edge('t', 'out', 'if'),
      edge('if', 'yes', 'task'),
      edge('if', 'no', 'end'),
      edge('task', 'out', 'wait'),
      edge('wait', 'out', 'end'),
    ],
  };

  it('segue os ramos, não escreve e não espera', async () => {
    const nodeDeps = deps();
    const steps = await simulateGraph(
      graph,
      { ...input, data: { valor: 250 } },
      nodeDeps,
    );
    expect(steps.map((step) => [step.nodeId, step.port])).toEqual([
      ['t', 'out'],
      ['if', 'yes'],
      ['task', 'out'],
      ['wait', 'out'],
      ['end', 'out'],
    ]);
    expect(steps.every((step) => step.simulated)).toBe(true);
    expect(nodeDeps.tasks.createTaskFromAutomation).not.toHaveBeenCalled();
    expect(steps[2].output).toMatchObject({
      simulated: true,
      config: { title: 'Grande: 250' },
    });
  });

  it('para no passo pedido', async () => {
    const steps = await simulateGraph(
      graph,
      { ...input, data: { valor: 5 }, stopAt: 'if' },
      deps(),
    );
    expect(steps.map((step) => step.nodeId)).toEqual(['t', 'if']);
    expect(steps[1].port).toBe('no');
  });

  it('um «Para cada» segue pelo item com o primeiro e depois por out', async () => {
    const forEach: WorkflowGraph = {
      nodes: [
        node('t', 'trigger.manual'),
        node('each', 'flow.for_each', { items: '{{lista}}' }),
        node('item', 'flow.set', {
          fields: [{ key: 'x', value: '{{each.item}}' }],
        }),
        node('out', 'flow.set', { fields: [{ key: 'y', value: 'fim' }] }),
      ],
      edges: [
        edge('t', 'out', 'each'),
        edge('each', 'item', 'item'),
        edge('each', 'out', 'out'),
      ],
    };
    const steps = await simulateGraph(
      forEach,
      { ...input, data: { lista: ['a', 'b'] } },
      deps(),
    );
    expect(steps.find((step) => step.nodeId === 'item')?.output).toEqual({
      x: 'a',
    });
    expect(steps.some((step) => step.nodeId === 'out')).toBe(true);
  });
});
