import { WorkflowGraph } from '../workflow.types';
import {
  ColumnActivity,
  freshColumnState,
  planColumnRuns,
  readColumnState,
} from './columnTrigger';

const graph: WorkflowGraph = {
  nodes: [
    { id: 't', type: 'trigger.column', name: 't', config: {}, x: 0, y: 0 },
  ],
  edges: [],
};
const activity = (id: string, at: string, stateId = 'col'): ColumnActivity => ({
  id,
  createdAt: new Date(at),
  task: {
    id: `task-${id}`,
    number: 7,
    title: 'Tarefa',
    description: '',
    priority: 'none',
    labels: [],
    stateId,
    externalId: null,
    externalUrl: null,
    project: { id: 'p', name: 'Projeto', identifier: 'PRJ' },
    state: { id: stateId, name: 'Feito' },
  },
});

describe('gatilho de coluna', () => {
  it('outra coluna recomeça', () => {
    const state = freshColumnState(
      'p',
      'col',
      new Date('2026-01-01T00:00:00Z'),
    );
    expect(readColumnState(state, 'p', 'col')).toEqual(state);
    expect(readColumnState(state, 'p', 'outra')).toBeNull();
  });

  it('uma execução por entrada nova ainda na coluna; as vistas não voltam', () => {
    const state = freshColumnState(
      'p',
      'col',
      new Date('2026-01-01T00:00:00Z'),
    );
    const first = planColumnRuns({ id: 'w', companyId: 'c' }, graph, state, [
      activity('a1', '2026-01-01T00:01:00Z'),
      activity('a2', '2026-01-01T00:02:00Z', 'saiu'),
      activity('a3', '2026-01-01T00:02:00Z'),
    ]);
    expect(first.runs).toHaveLength(2);
    expect(first.runs[0]).toMatchObject({
      trigger: 'column',
      triggerData: { externalId: 'task:task-a1', task: { key: 'PRJ-7' } },
    });
    expect(first.state.cursor).toBe('2026-01-01T00:02:00.000Z');
    expect(first.state.seen).toEqual(['a2', 'a3']);
    const again = planColumnRuns(
      { id: 'w', companyId: 'c' },
      graph,
      first.state,
      [
        activity('a3', '2026-01-01T00:02:00Z'),
        activity('a4', '2026-01-01T00:03:00Z'),
      ],
    );
    expect(again.runs).toHaveLength(1);
    expect(again.state.seen).toEqual(['a4']);
  });
});
