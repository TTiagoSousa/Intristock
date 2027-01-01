import {
  freshGmailState,
  gmailTriggerConfig,
  gmailTriggerQuery,
  planGmailRuns,
  readGmailState,
} from './gmailTrigger';

const graph = {
  nodes: [
    { id: 't', type: 'trigger.gmail', name: 'Email', x: 0, y: 0, config: {} },
  ],
  edges: [],
};
const email = (id: string, at: string) => ({
  id,
  threadId: id,
  from: 'a@x.pt',
  to: 'b@y.pt',
  subject: id,
  snippet: '',
  isBulk: false,
  unread: true,
  labelIds: ['INBOX'],
  receivedAt: new Date(at),
});

describe('gatilho do Gmail', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  const config = gmailTriggerConfig({
    connectionId: 'c1',
    query: ' from:x ',
    inboxOnly: true,
  })!;

  it('começa de agora e lê a pesquisa', () => {
    const state = freshGmailState(config, now);
    expect(gmailTriggerQuery(state)).toBe(
      `from:x in:inbox -in:sent after:${now.getTime() / 1000}`,
    );
    expect(readGmailState(state, config)).toEqual(state);
    expect(readGmailState(state, { ...config, query: 'outra' })).toBeNull();
  });

  it('uma execução por email novo, dos mais antigos aos mais recentes', () => {
    const state = { ...freshGmailState(config, now), seen: ['old'] };
    const plan = planGmailRuns(
      { id: 'w', companyId: 'co' },
      graph,
      state,
      [
        email('b', '2026-12-30T12:02:00Z'),
        email('old', '2026-12-30T12:00:30Z'),
        email('a', '2026-12-30T12:01:00Z'),
      ],
      { id: 'c1', email: 'eu@x.pt' },
      new Date('2026-12-30T12:03:00Z'),
    );
    expect(
      plan.runs.map(
        (run) => (run.triggerData as { externalId: string }).externalId,
      ),
    ).toEqual(['gmail:a', 'gmail:b']);
    expect(plan.state.seen).toEqual(['old', 'a', 'b']);
  });
});
