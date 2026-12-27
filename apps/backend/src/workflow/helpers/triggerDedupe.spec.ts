import {
  dedupeTriggerItems,
  freshTriggerState,
  readTriggerState,
} from './triggerDedupe';
import { planTriggeredRuns, PolledItem } from './planTriggeredRuns';
import { WorkflowGraph } from '../workflow.types';

const at = (iso: string) => new Date(iso);
const item = (
  id: number,
  createdAt: string,
  labels: string[] = [],
): PolledItem => ({
  id,
  number: id,
  title: `Issue ${id}`,
  body: '',
  url: `https://github.com/a/b/issues/${id}`,
  state: 'open',
  author: 'ana',
  labels,
  createdAt: at(createdAt),
});

describe('triggerDedupe', () => {
  const start = freshTriggerState('repo', at('2026-12-27T10:00:00Z'));

  it('ao ligar não vai buscar as de antes', () => {
    const { fresh } = dedupeTriggerItems(start, [
      item(1, '2026-12-27T09:00:00Z'),
    ]);
    expect(fresh).toEqual([]);
  });

  it('cada uma dispara uma vez, mesmo com a folga das voltas', () => {
    const first = dedupeTriggerItems(start, [
      item(3, '2026-12-27T10:05:00Z'),
      item(2, '2026-12-27T10:01:00Z'),
    ]);
    expect(first.fresh.map((row) => row.id)).toEqual([2, 3]);
    expect(first.state.since).toBe('2026-12-27T10:05:00.000Z');
    // A volta seguinte pede desde um pouco antes: as mesmas não voltam
    const second = dedupeTriggerItems(first.state, [
      item(3, '2026-12-27T10:05:00Z'),
      item(4, '2026-12-27T10:05:00Z'),
    ]);
    expect(second.fresh.map((row) => row.id)).toEqual([4]);
    expect(second.state.seen).toEqual([2, 3, 4]);
  });

  it('outro repositório recomeça', () => {
    expect(readTriggerState(start, 'outro')).toBeNull();
    expect(readTriggerState(start, 'repo')).toEqual(start);
    expect(readTriggerState(null, 'repo')).toBeNull();
  });
});

describe('planTriggeredRuns', () => {
  const graph: WorkflowGraph = {
    nodes: [
      {
        id: 't',
        type: 'trigger.github.issue_opened',
        name: 'Gatilho',
        config: { repositoryId: 'repo', labels: ['Bug'] },
        x: 0,
        y: 0,
      },
    ],
    edges: [],
  };
  const repository = {
    id: 'repo',
    githubId: 4242,
    fullName: 'a/b',
    htmlUrl: 'https://github.com/a/b',
  };

  it('sem estado começa de agora e não dispara', () => {
    const plan = planTriggeredRuns(
      { id: 'w', companyId: 'c', triggerState: null },
      graph,
      'issue',
      repository,
      [item(1, '2026-12-27T10:01:00Z', ['bug'])],
      at('2026-12-27T11:00:00Z'),
    );
    expect(plan.runs).toEqual([]);
    expect(plan.changed).toBe(true);
    expect(plan.state.since).toBe('2026-12-27T11:00:00.000Z');
  });

  it('as novas com a etiqueta viram execuções; as outras só ficam vistas', () => {
    const plan = planTriggeredRuns(
      {
        id: 'w',
        companyId: 'c',
        triggerState: {
          ...freshTriggerState('repo', at('2026-12-27T10:00:00Z')),
        },
      },
      graph,
      'issue',
      repository,
      [
        item(1, '2026-12-27T10:01:00Z', ['bug']),
        item(2, '2026-12-27T10:02:00Z', ['docs']),
      ],
    );
    expect(plan.runs).toHaveLength(1);
    expect(plan.runs[0]).toMatchObject({
      workflowId: 'w',
      status: 'queued',
      trigger: 'github',
      pending: ['t'],
    });
    // O id do repositório no GitHub (não muda com o nome); o antigo para as tarefas de antes
    expect(plan.runs[0].triggerData).toMatchObject({
      externalId: 'issue:4242:1',
      legacyExternalId: 'issue:a/b:1',
    });
    expect(plan.state.seen).toEqual([1, 2]);
  });
});

describe('o id da origem', () => {
  it('não depende do nome do repositório', () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: 't',
          type: 'trigger.github.pr_opened',
          name: 'Gatilho',
          config: { repositoryId: 'repo' },
          x: 0,
          y: 0,
        },
      ],
      edges: [],
    };
    const state = freshTriggerState('repo', at('2026-12-27T10:00:00Z'));
    const idOf = (fullName: string) =>
      (
        planTriggeredRuns(
          { id: 'w', companyId: 'c', triggerState: { ...state } },
          graph,
          'pr',
          { id: 'repo', githubId: 7, fullName, htmlUrl: '' },
          [item(5, '2026-12-27T10:01:00Z')],
        ).runs[0].triggerData as Record<string, unknown>
      ).externalId;
    expect(idOf('a/b')).toBe('pr:7:5');
    expect(idOf('a/renamed')).toBe('pr:7:5');
  });
});
