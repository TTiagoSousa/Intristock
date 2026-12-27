import { githubChangeFor } from './githubChangeFor';

const issue = (state: string, status: string, kind = 'issue') => ({
  kind,
  state,
  status,
});

describe('githubChangeFor', () => {
  it('feita fecha como concluída e cancelada como não planeada', () => {
    expect(githubChangeFor(issue('open', 'todo'), 'done')).toEqual({
      state: 'closed',
      state_reason: 'completed',
    });
    expect(githubChangeFor(issue('closed', 'done'), 'cancelled')).toEqual({
      state: 'closed',
      state_reason: 'not_planned',
    });
  });

  it('sair de feita reabre; entre estados abertos não muda nada', () => {
    expect(githubChangeFor(issue('closed', 'done'), 'in_progress')).toEqual({
      state: 'open',
      state_reason: 'reopened',
    });
    expect(githubChangeFor(issue('open', 'todo'), 'review')).toBeNull();
  });

  it('um PR nunca se fecha daqui', () => {
    expect(githubChangeFor(issue('open', 'todo', 'pull'), 'done')).toBeNull();
  });
});
