import { ConflictException } from '@nestjs/common';
import { retryWorkflowRun } from './retryWorkflowRun';
import { WorkflowDeps } from './workflowDeps';

jest.mock('./assertWorkflowAccess', () => ({
  assertWorkflowAccess: () =>
    Promise.resolve({
      workflow: {
        id: 'w',
        companyId: 'c',
        nodes: [
          {
            id: 't',
            type: 'trigger.manual',
            name: 'Gatilho',
            config: {},
            x: 0,
            y: 0,
          },
        ],
        edges: [],
      },
    }),
}));

/** Uma base com uma execução falhada e o `retryOfId` único, como no schema. */
function fakeDeps(original: Record<string, unknown>) {
  const runs: Record<string, unknown>[] = [original];
  const workflowRepository = {
    findRun: (id: string) =>
      Promise.resolve(runs.find((run) => run.id === id) ?? null),
    findRetryRun: (retryOfId: string) =>
      Promise.resolve(runs.find((run) => run.retryOfId === retryOfId) ?? null),
    countQueued: () => Promise.resolve(0),
    createRun: (data: Record<string, unknown>) => {
      if (runs.some((run) => run.retryOfId && run.retryOfId === data.retryOfId))
        return Promise.reject(
          Object.assign(new Error('unique'), { code: 'P2002' }),
        );
      const run = { ...data, id: `r${runs.length}` };
      runs.push(run);
      return Promise.resolve(run);
    },
  };
  return {
    runs,
    deps: { workflowRepository } as unknown as WorkflowDeps,
  };
}

describe('retryWorkflowRun', () => {
  it('uma execução só se repete uma vez (a segunda é 409)', async () => {
    const { runs, deps } = fakeDeps({
      id: 'r0',
      workflowId: 'w',
      status: 'failed',
      triggerData: { trigger: 'manual' },
    });
    const first = await retryWorkflowRun('u', 'c', 'w', 'r0', deps);
    expect(first.status).toBe('queued');
    expect(runs[1]).toMatchObject({
      retryOfId: 'r0',
      triggerData: { retryOf: 'r0', originRunId: 'r0' },
    });
    await expect(retryWorkflowRun('u', 'c', 'w', 'r0', deps)).rejects.toThrow(
      ConflictException,
    );
  });

  it('duas ao mesmo tempo: o conflito da chave única também é 409', async () => {
    const { deps } = fakeDeps({
      id: 'r0',
      workflowId: 'w',
      status: 'cancelled',
      triggerData: {},
    });
    (
      deps.workflowRepository as unknown as { findRetryRun: () => unknown }
    ).findRetryRun = () => Promise.resolve(null);
    await retryWorkflowRun('u', 'c', 'w', 'r0', deps);
    await expect(retryWorkflowRun('u', 'c', 'w', 'r0', deps)).rejects.toThrow(
      ConflictException,
    );
  });

  it('a repetição de uma repetição guarda a execução de origem', async () => {
    const { runs, deps } = fakeDeps({
      id: 'r5',
      workflowId: 'w',
      status: 'failed',
      retryOfId: 'r4',
      triggerData: { originRunId: 'r1' },
    });
    await retryWorkflowRun('u', 'c', 'w', 'r5', deps);
    expect(runs[1]).toMatchObject({
      retryOfId: 'r5',
      triggerData: { originRunId: 'r1' },
    });
  });
});
