import { retryFromStep } from './retryFromStep';

const at = new Date('2026-12-28T10:00:00Z');
const step = (nodeId: string, status: string, port: string | null = 'out') => ({
  nodeId,
  nodeName: nodeId,
  nodeType: 'company.log',
  status,
  port,
  input: {},
  output: { ok: nodeId },
  error: status === 'failed' ? 'falhou' : null,
  startedAt: at,
  finishedAt: at,
});
const graph = {
  nodes: ['trigger', 'a', 'b', 'c'].map((id) => ({
    id,
    type: 'x',
    name: id,
    x: 0,
    y: 0,
    config: {},
  })),
  edges: [],
};

describe('retryFromStep', () => {
  it('copia os passos que correram bem e recomeça no que falhou', () => {
    const plan = retryFromStep(
      {
        pending: [],
        steps: [
          step('trigger', 'succeeded'),
          step('a', 'succeeded'),
          step('b', 'failed', null),
        ],
      },
      graph,
    );
    expect(plan?.pending).toEqual(['b']);
    expect(plan?.steps.map((item) => item.nodeId)).toEqual(['trigger', 'a']);
  });

  it('um passo que seguiu pela porta de erro conta como feito', () => {
    const plan = retryFromStep(
      {
        pending: ['c'],
        steps: [step('trigger', 'succeeded'), step('a', 'failed', 'error')],
      },
      graph,
    );
    expect(plan?.pending).toEqual(['c']);
    expect(plan?.steps.map((item) => item.nodeId)).toEqual(['trigger', 'a']);
  });

  it('sem nada por correr (ou o passo já não existe) devolve null', () => {
    expect(
      retryFromStep(
        { pending: [], steps: [step('trigger', 'succeeded')] },
        graph,
      ),
    ).toBeNull();
    expect(
      retryFromStep(
        { pending: [], steps: [step('gone', 'failed', null)] },
        graph,
      ),
    ).toBeNull();
  });
});
