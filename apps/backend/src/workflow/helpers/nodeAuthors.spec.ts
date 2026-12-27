import { WorkflowGraph } from '../workflow.types';
import { nextNodeAuthors, readNodeAuthors } from './nodeAuthors';

const graphOf = (config: Record<string, unknown>): WorkflowGraph => ({
  nodes: [
    { id: 't', type: 'trigger.manual', name: 'G', config: {}, x: 0, y: 0 },
    { id: 'a', type: 'project.comment', name: 'A', config, x: 0, y: 0 },
  ],
  edges: [],
});

describe('nodeAuthors', () => {
  it('um passo mudado fica de quem guarda; um igual (mesmo movido) fica de quem o tinha', () => {
    const before = graphOf({ projectId: 'p', body: 'x' });
    const moved = {
      ...before,
      nodes: before.nodes.map((n) => ({ ...n, x: 9 })),
    };
    expect(nextNodeAuthors(before, moved, { a: 'ana' }, 'bruno', 'zé')).toEqual(
      {
        t: 'zé',
        a: 'ana',
      },
    );
    const changed = graphOf({ projectId: 'q', body: 'x' });
    expect(
      nextNodeAuthors(before, changed, { a: 'ana' }, 'bruno', 'zé'),
    ).toEqual({
      t: 'zé',
      a: 'bruno',
    });
  });

  it('lê só os pares válidos', () => {
    expect(readNodeAuthors({ nodeAuthors: { a: 'ana', b: 3 } })).toEqual({
      a: 'ana',
    });
    expect(readNodeAuthors(null)).toEqual({});
  });
});
