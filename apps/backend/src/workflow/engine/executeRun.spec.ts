import { executeRun, INTERRUPTED } from './executeRun';
import { RunGate } from './runGate';
import { NodeDeps } from '../nodes/nodeTypes';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { WorkflowGraph } from '../workflow.types';

type Step = {
  id: string;
  nodeId: string;
  status: string;
  port: string | null;
  output: unknown;
  error: string | null;
};

/** Uma base em memória com uma execução, o suficiente para o motor. */
function fakeRepository(
  graph: WorkflowGraph,
  settings: object = {},
  retries: Record<string, string | null> = {},
) {
  const run = {
    id: 'r',
    retryOfId: retries.r ?? null,
    workflowId: 'w',
    companyId: 'c',
    status: 'running',
    trigger: 'manual',
    triggerData: {
      item: { title: 'Falha', labels: ['bug'], url: 'u' },
      externalId: 'issue:a/b:1',
    } as unknown,
    graph,
    pending: [graph.nodes[0].id],
    error: null as string | null,
    steps: [] as Step[],
  };
  const repository = {
    findRun: () => Promise.resolve({ ...run, steps: [...run.steps] }),
    findWorkflow: () => Promise.resolve({ settings }),
    findRunStatus: () => Promise.resolve(run.status),
    findRetryOf: (id: string) =>
      Promise.resolve(id in retries ? retries[id] : undefined),
    createStep: (data: { nodeId: string }) => {
      const step: Step = {
        id: `s${run.steps.length}`,
        nodeId: data.nodeId,
        status: 'running',
        port: null,
        output: null,
        error: null,
      };
      run.steps.push(step);
      return Promise.resolve(step);
    },
    updateStep: (id: string, data: Partial<Step>) => {
      Object.assign(run.steps.find((step) => step.id === id)!, data);
      return Promise.resolve();
    },
    updateRunIf: (
      _: string,
      status: string[],
      data: Record<string, unknown>,
    ) => {
      if (!status.includes(run.status)) return Promise.resolve(false);
      Object.assign(run, data);
      return Promise.resolve(true);
    },
  };
  return { run, repository: repository as unknown as PrismaWorkflowRepository };
}

const deps = (
  create: jest.Mock,
  tasks: Partial<NodeDeps['tasks']> = {},
): NodeDeps => ({
  tasks: {
    createTaskFromAutomation: create,
    moveTaskByExternalId: jest.fn(),
    addAutomationComment: jest.fn(),
    findTaskByExternalId: jest.fn(),
    ...tasks,
  },
  findProject: () => Promise.resolve({ companyId: 'c', archivedAt: null }),
});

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

const graph: WorkflowGraph = {
  nodes: [
    node('t', 'trigger.manual'),
    node('cond', 'flow.if', {
      rules: {
        match: 'all',
        rules: [
          { left: '{{item.labels}}', operator: 'contains', right: 'bug' },
        ],
      },
    }),
    node('task', 'project.create_task', {
      projectId: 'p',
      title: 'Bug: {{item.title}}',
    }),
    node('other', 'project.create_task', { projectId: 'p', title: 'Outra' }),
    node('onError', 'flow.if', {
      rules: {
        match: 'all',
        rules: [{ left: '{{item.title}}', operator: 'equals', right: 'Outra' }],
      },
    }),
  ],
  edges: [
    { id: 'e1', from: 't', port: 'out', to: 'cond' },
    { id: 'e2', from: 'cond', port: 'yes', to: 'task' },
    { id: 'e3', from: 'cond', port: 'no', to: 'other' },
  ],
};

describe('executeRun', () => {
  it('segue o ramo da condição e cria a tarefa com o título feito das fichas', async () => {
    const create = jest
      .fn()
      .mockResolvedValue({ id: 'k', key: 'P-1', title: 'x', created: true });
    const { run, repository } = fakeRepository(graph);
    await executeRun('r', repository, deps(create));
    expect(run.status).toBe('succeeded');
    expect(run.steps.map((step) => step.nodeId)).toEqual(['t', 'cond', 'task']);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Bug: Falha',
        externalId: 'issue:a/b:1',
        source: 'workflow',
      }),
    );
  });

  it('um erro sem porta de erro ligada falha a execução', async () => {
    const create = jest.fn().mockRejectedValue(new Error('em baixo'));
    const { run, repository } = fakeRepository(graph);
    await executeRun('r', repository, deps(create));
    expect(run.status).toBe('failed');
    expect(run.error).toBe('task: em baixo');
  });

  it('com a porta de erro ligada segue por ela', async () => {
    const create = jest.fn().mockRejectedValue(new Error('em baixo'));
    const withError: WorkflowGraph = {
      ...graph,
      edges: [
        ...graph.edges,
        { id: 'e4', from: 'task', port: 'error', to: 'onError' },
      ],
    };
    const { run, repository } = fakeRepository(withError);
    await executeRun('r', repository, deps(create));
    expect(run.status).toBe('succeeded');
    expect(
      run.steps.map((step) => [step.nodeId, step.status, step.port]),
    ).toEqual([
      ['t', 'succeeded', 'out'],
      ['cond', 'succeeded', 'yes'],
      ['task', 'failed', 'error'],
      ['onError', 'succeeded', 'no'],
    ]);
  });

  it('para quando alguém a cancela', async () => {
    const create = jest.fn();
    const { run, repository } = fakeRepository(graph);
    run.status = 'cancelled';
    await executeRun('r', repository, deps(create));
    expect(run.steps).toEqual([]);
  });
});

const step = (nodeId: string, status: string, error: string | null = null) => ({
  id: `old-${nodeId}`,
  nodeId,
  status,
  port: status === 'succeeded' ? 'out' : null,
  output: {},
  error,
});

const created = () =>
  jest
    .fn()
    .mockResolvedValue({ id: 'k', key: 'P-1', title: 'x', created: true });

describe('executeRun depois de um reinício', () => {
  const simple: WorkflowGraph = {
    nodes: [
      node('t', 'trigger.manual'),
      node('task', 'project.create_task', { projectId: 'p', title: 'T' }),
    ],
    edges: [{ id: 'e1', from: 't', port: 'out', to: 'task' }],
  };

  it('o passo que ficou a correr fica interrupted e corre outra vez', async () => {
    const create = created();
    const { run, repository } = fakeRepository(simple);
    run.steps.push(step('t', 'succeeded'), step('task', 'running'));
    run.pending = ['task'];
    await executeRun('r', repository, deps(create));
    expect(run.steps[1]).toMatchObject({
      status: 'interrupted',
      error: INTERRUPTED,
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect(run.status).toBe('succeeded');
  });

  it('num segundo reinício, um interrupted não conta como feito', async () => {
    for (const old of [
      step('task', 'interrupted', INTERRUPTED),
      // Os de antes do estado `interrupted`
      step('task', 'failed', INTERRUPTED),
    ]) {
      const create = created();
      const { run, repository } = fakeRepository(simple);
      run.steps.push(step('t', 'succeeded'), old);
      run.pending = ['task'];
      await executeRun('r', repository, deps(create));
      expect(create).toHaveBeenCalledTimes(1);
      expect(run.steps.map((item) => [item.nodeId, item.status])).toEqual([
        ['t', 'succeeded'],
        ['task', old.status],
        ['task', 'succeeded'],
      ]);
      expect(run.status).toBe('succeeded');
    }
  });
});

describe('executeRun: o comentário', () => {
  const commentGraph: WorkflowGraph = {
    nodes: [
      node('t', 'trigger.manual'),
      node('note', 'project.comment', { projectId: 'p', body: 'Visto' }),
    ],
    edges: [{ id: 'e1', from: 't', port: 'out', to: 'note' }],
  };

  it('leva a chave da execução de origem (uma repetição segue o retryOfId até à primeira)', async () => {
    const add = jest.fn().mockResolvedValue({});
    const { run, repository } = fakeRepository(
      commentGraph,
      {},
      { r: 'r1', r1: 'r0', r0: null },
    );
    await executeRun(
      'r',
      repository,
      deps(jest.fn(), {
        findTaskByExternalId: jest.fn().mockResolvedValue({ id: 'k' }),
        addAutomationComment: add,
      }),
    );
    expect(run.status).toBe('succeeded');
    expect(add).toHaveBeenCalledWith('k', 'workflow', 'Visto', 'run:r0:note');
  });

  it('o conflito da chave é «já feito», e acha a tarefa pelo id antigo', async () => {
    const find = jest.fn((_: string, id: string) =>
      Promise.resolve(id === 'issue:a/b:1' ? { id: 'old' } : null),
    );
    const add = jest
      .fn()
      .mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
    const { run, repository } = fakeRepository(commentGraph);
    run.triggerData = {
      externalId: 'issue:4242:1',
      legacyExternalId: 'issue:a/b:1',
    };
    await executeRun(
      'r',
      repository,
      deps(jest.fn(), {
        findTaskByExternalId: find,
        addAutomationComment: add,
      }),
    );
    expect(run.status).toBe('succeeded');
    expect(add).toHaveBeenCalledWith('old', 'workflow', 'Visto', 'run:r:note');
    expect(run.steps[1]).toMatchObject({
      status: 'succeeded',
      output: { taskId: 'old', externalId: 'issue:a/b:1', created: false },
    });
  });
});

describe('executeRun: o que se vê ao correr', () => {
  const gate = (over: Partial<RunGate>): RunGate => ({
    companyBlock: () => Promise.resolve(null),
    authorBlock: () => Promise.resolve(null),
    ...over,
  });

  it('a empresa desativada ou o módulo desligado cancelam a execução', async () => {
    const create = created();
    const { run, repository } = fakeRepository(graph);
    await executeRun('r', repository, deps(create), {
      gate: gate({
        companyBlock: () =>
          Promise.resolve('O módulo Workflows está desligado'),
      }),
    });
    expect(run.status).toBe('cancelled');
    expect(run.error).toBe('O módulo Workflows está desligado');
    expect(run.steps).toEqual([]);
  });

  it('os passos dos projetos pedem também o módulo projects', async () => {
    const block = jest.fn((_: string, modules: string[] = []) =>
      Promise.resolve(
        modules.includes('projects') ? 'Projetos desligado' : null,
      ),
    );
    const create = created();
    const { run, repository } = fakeRepository(graph);
    await executeRun('r', repository, deps(create), {
      gate: gate({ companyBlock: block }),
    });
    expect(run.status).toBe('cancelled');
    expect(run.steps.map((item) => item.nodeId)).toEqual(['t', 'cond']);
    expect(create).not.toHaveBeenCalled();
  });

  it('quem guardou o passo e já não pode faz falhar o passo', async () => {
    const create = created();
    const { run, repository } = fakeRepository(graph);
    await executeRun('r', repository, deps(create), {
      gate: gate({
        authorBlock: (_, item) =>
          Promise.resolve(
            item.id === 'task' ? 'Quem guardou já não está' : null,
          ),
      }),
    });
    expect(create).not.toHaveBeenCalled();
    expect(run.status).toBe('failed');
    expect(run.error).toBe('task: Quem guardou já não está');
  });
});
