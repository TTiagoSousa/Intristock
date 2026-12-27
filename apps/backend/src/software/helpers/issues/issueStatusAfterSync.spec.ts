import { issueStatusAfterSync } from './issueStatusAfterSync';

describe('issueStatusAfterSync', () => {
  it('uma nova aberta começa em «por fazer» e uma fechada já vem feita ou cancelada', () => {
    expect(issueStatusAfterSync(undefined, { state: 'open' })).toBe('todo');
    expect(issueStatusAfterSync(undefined, { state: 'closed' })).toBe('done');
    expect(
      issueStatusAfterSync(undefined, {
        state: 'closed',
        stateReason: 'not_planned',
      }),
    ).toBe('cancelled');
  });

  it('fechada no GitHub passa a feita, menos a cancelada', () => {
    expect(
      issueStatusAfterSync(
        { state: 'open', status: 'in_progress' },
        { state: 'closed' },
      ),
    ).toBe('done');
    expect(
      issueStatusAfterSync(
        { state: 'open', status: 'cancelled' },
        { state: 'closed' },
      ),
    ).toBeUndefined();
  });

  it('reaberta no GitHub volta a «por fazer» se estava feita', () => {
    expect(
      issueStatusAfterSync(
        { state: 'closed', status: 'done' },
        { state: 'open' },
      ),
    ).toBe('todo');
    expect(
      issueStatusAfterSync(
        { state: 'closed', status: 'review' },
        { state: 'open' },
      ),
    ).toBeUndefined();
  });

  it('sem mudança no GitHub fica o estado de cá', () => {
    expect(
      issueStatusAfterSync(
        { state: 'open', status: 'review' },
        { state: 'open' },
      ),
    ).toBeUndefined();
  });
});
