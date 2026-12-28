import { executeRun, FinishedRun } from './executeRun';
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
  attempt: number;
  waitUntil: Date | null;
};

type Child = {
  id: string;
  status: string;
  error: string | null;
  result: unknown;
  triggerData: unknown;
};

/** Uma base em memória com uma execução: as esperas, as tentativas e as de dentro. */
function fakeRepository(graph: WorkflowGraph, triggerData: unknown = {}) {
  const run = {
    id: 'r',
    retryOfId: null,
    workflowId: 'w',
    companyId: 'c',
    status: 'running',
    trigger: 'manual',
    triggeredById: 'u',
    triggerData,
    graph,
    pending: [graph.nodes[0].id],
    error: null as string | null,
    waitUntil: null as Date | null,
    result: null as unknown,
    parentRunId: null,
    seed: null,
    steps: [] as Step[],
  };
  const children: Child[] = [];
  const created: Record<string, unknown>[] = [];
  const repository = {
    findRun: () =>
      Promise.resolve({ ...run, steps: run.steps.map((s) => ({ ...s })) }),
    findWorkflow: () => Promise.resolve({ settings: {} }),
    findRunStatus: () => Promise.resolve(run.status),
    findRetryOf: () => Promise.resolve(null),
    createStep: (data: { nodeId: string; attempt?: number }) => {
      const step: Step = {
        id: `s${run.steps.length}`,
        nodeId: data.nodeId,
        status: 'running',
        port: null,
        output: null,
        error: null,
        attempt: data.attempt ?? 1,
        waitUntil: null,
      };
      run.steps.push(step);
      return Promise.resolve(step);
    },
    updateStep: (id: string, data: Partial<Step>) => {
      const step = run.steps.find((item) => item.id === id)!;
      for (const [key, value] of Object.entries(data))
        if (value !== undefined) (step as Record<string, unknown>)[key] = value;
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
    createRuns: (data: Record<string, unknown>[]) => {
      created.push(...data);
      data.forEach((item, index) =>
        children.push({
          id: `child${index}`,
          status: 'queued',
          error: null,
          result: null,
          triggerData: item.triggerData,
        }),
      );
      return Promise.resolve(data.length);
    },
    findChildRuns: () =>
      Promise.resolve(children.map((child) => ({ ...child }))),
  };
  return {
    run,
    children,
    created,
    repository: repository as unknown as PrismaWorkflowRepository,
  };
}

const deps = (create: jest.Mock): NodeDeps => ({
  tasks: {
    createTaskFromAutomation: create,
    moveTaskByExternalId: jest.fn(),
    addAutomationComment: jest.fn(),
    findTaskByExternalId: jest.fn(),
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
const edge = (from: string, port: string, to: string) => ({
  id: `${from}-${port}-${to}`,
  from,
  port,
  to,
});

const later = (ms: number) => () => new Date(Date.now() + ms);

describe('executeRun: esperar', () => {
  const graph: WorkflowGraph = {
    nodes: [
      node('t', 'trigger.manual'),
      node('wait', 'flow.wait', {
        mode: 'duration',
        duration: { amount: 1, unit: 'hours' },
      }),
      node('set', 'flow.set', { fields: [{ key: 'done', value: 'sim' }] }),
    ],
    edges: [edge('t', 'out', 'wait'), edge('wait', 'out', 'set')],
  };

  it('fica à espera até à hora e continua depois de a acordarem', async () => {
    const { run, repository } = fakeRepository(graph);
    await executeRun('r', repository, deps(jest.fn()));
    expect(run.status).toBe('waiting');
    expect(run.waitUntil).toBeInstanceOf(Date);
    expect(run.steps.find((s) => s.nodeId === 'wait')?.status).toBe('waiting');
    expect(run.steps.some((s) => s.nodeId === 'set')).toBe(false);

    // Antes da hora, acordada por engano: continua à espera
    run.status = 'running';
    await executeRun('r', repository, deps(jest.fn()));
    expect(run.status).toBe('waiting');

    // Depois da hora
    run.status = 'running';
    await executeRun('r', repository, deps(jest.fn()), {
      now: later(2 * 3_600_000),
    });
    expect(run.status).toBe('succeeded');
    expect(run.steps.find((s) => s.nodeId === 'wait')?.status).toBe(
      'succeeded',
    );
    expect(run.steps.find((s) => s.nodeId === 'set')?.output).toEqual({
      done: 'sim',
    });
    expect(run.result).toEqual({ done: 'sim' });
  });
});

describe('executeRun: tentar outra vez', () => {
  const graph: WorkflowGraph = {
    nodes: [
      node('t', 'trigger.manual'),
      node('task', 'project.create_task', {
        projectId: 'p',
        title: 'Olá',
        retries: 1,
        retryMinutes: 5,
      }),
    ],
    edges: [edge('t', 'out', 'task')],
  };

  it('uma falha com retries espera e corre a tentativa seguinte', async () => {
    const create = jest
      .fn()
      .mockRejectedValueOnce(new Error('em baixo'))
      .mockResolvedValueOnce({ id: 'task1', key: 'P-1', created: true });
    const { run, repository } = fakeRepository(graph);
    await executeRun('r', repository, deps(create));
    expect(run.status).toBe('waiting');
    const first = run.steps.find((s) => s.nodeId === 'task')!;
    expect(first.status).toBe('failed');
    expect(first.waitUntil).toBeInstanceOf(Date);

    run.status = 'running';
    await executeRun('r', repository, deps(create), {
      now: later(10 * 60_000),
    });
    expect(run.status).toBe('succeeded');
    const attempts = run.steps.filter((s) => s.nodeId === 'task');
    expect(attempts.map((s) => [s.status, s.attempt])).toEqual([
      ['failed', 1],
      ['succeeded', 2],
    ]);
  });

  it('sem mais tentativas, com onFail continue, segue pela primeira porta', async () => {
    const create = jest.fn().mockRejectedValue(new Error('em baixo'));
    const g: WorkflowGraph = {
      nodes: [
        node('t', 'trigger.manual'),
        node('task', 'project.create_task', {
          projectId: 'p',
          title: 'x',
          onFail: 'continue',
        }),
        node('set', 'flow.set', {
          fields: [{ key: 'erro', value: '{{task.error}}' }],
        }),
      ],
      edges: [edge('t', 'out', 'task'), edge('task', 'out', 'set')],
    };
    const { run, repository } = fakeRepository(g);
    await executeRun('r', repository, deps(create));
    expect(run.status).toBe('succeeded');
    expect(run.steps.find((s) => s.nodeId === 'set')?.output).toEqual({
      erro: 'em baixo',
    });
  });
});

describe('executeRun: para cada', () => {
  const graph: WorkflowGraph = {
    nodes: [
      node('t', 'trigger.manual'),
      node('each', 'flow.for_each', { items: '{{trigger.data.list}}' }),
      node('item', 'flow.set', {
        fields: [{ key: 'x', value: '{{each.item}}' }],
      }),
      node('after', 'flow.set', {
        fields: [{ key: 'n', value: '{{each.count}}' }],
      }),
    ],
    edges: [
      edge('t', 'out', 'each'),
      edge('each', 'item', 'item'),
      edge('each', 'out', 'after'),
    ],
  };

  it('cria uma execução por item, espera por todas e segue com os resultados', async () => {
    const { run, children, created, repository } = fakeRepository(graph, {
      trigger: 'manual',
      data: { list: ['a', 'b'] },
    });
    await executeRun('r', repository, deps(jest.fn()));
    expect(run.status).toBe('waiting');
    expect(run.waitUntil).toBeNull();
    expect(created).toHaveLength(2);
    expect(created[0]).toMatchObject({
      trigger: 'for_each',
      parentRunId: 'r',
      pending: ['item'],
      seed: { each: { item: 'a', index: 0, count: 2 } },
    });
    expect(run.steps.some((s) => s.nodeId === 'after')).toBe(false);

    // Uma ainda a correr: continua à espera
    children[0].status = 'succeeded';
    children[0].result = { x: 'a' };
    run.status = 'running';
    await executeRun('r', repository, deps(jest.fn()));
    expect(run.status).toBe('waiting');

    children[1].status = 'failed';
    children[1].error = 'mal';
    run.status = 'running';
    await executeRun('r', repository, deps(jest.fn()));
    expect(run.status).toBe('succeeded');
    const each = run.steps.find((s) => s.nodeId === 'each')!;
    expect(each.status).toBe('succeeded');
    expect(each.output).toMatchObject({ count: 2, succeeded: 1, failed: 1 });
    expect(run.steps.find((s) => s.nodeId === 'after')?.output).toEqual({
      n: 2,
    });
  });
});

describe('executeRun: finalizar', () => {
  it('acaba logo, com a falha e o passo, e avisa quem vem depois', async () => {
    const graph: WorkflowGraph = {
      nodes: [
        node('t', 'trigger.manual'),
        node('stop', 'flow.stop', {
          status: 'failed',
          message: 'Não há stock',
        }),
      ],
      edges: [edge('t', 'out', 'stop')],
    };
    const { run, repository } = fakeRepository(graph);
    const finished: FinishedRun[] = [];
    await executeRun('r', repository, deps(jest.fn()), {
      afterFinish: (item) => {
        finished.push(item);
        return Promise.resolve();
      },
    });
    expect(run.status).toBe('failed');
    expect(run.error).toBe('stop: Não há stock');
    expect(finished[0]).toMatchObject({
      status: 'failed',
      failedNode: { id: 'stop', name: 'stop' },
      restart: false,
    });
  });

  it('com restart pede para correr outra vez', async () => {
    const graph: WorkflowGraph = {
      nodes: [
        node('t', 'trigger.manual'),
        node('stop', 'flow.stop', { status: 'restart' }),
      ],
      edges: [edge('t', 'out', 'stop')],
    };
    const { run, repository } = fakeRepository(graph);
    const finished: FinishedRun[] = [];
    await executeRun('r', repository, deps(jest.fn()), {
      afterFinish: (item) => {
        finished.push(item);
        return Promise.resolve();
      },
    });
    expect(run.status).toBe('succeeded');
    expect(finished[0]).toMatchObject({ status: 'succeeded', restart: true });
  });
});
