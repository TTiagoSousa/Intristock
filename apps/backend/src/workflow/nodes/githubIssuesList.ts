import { githubNode, labelsOf, takeOf } from './githubNode';

/** As issues de um repositório (abertas, fechadas ou todas; com etiquetas), as mais recentes primeiro. */
export const githubIssuesList = githubNode({
  type: 'github.issues_list',
  operation: 'issues.list',
  write: false,
  config: [
    {
      key: 'state',
      kind: 'select',
      options: ['open', 'closed', 'all'],
      default: 'open',
    },
    { key: 'labels', kind: 'labels', default: [] },
    { key: 'take', kind: 'number', min: 1, max: 100, default: 20 },
  ],
  params: (ctx) => ({
    state: typeof ctx.config.state === 'string' ? ctx.config.state : 'open',
    labels: labelsOf(ctx),
    take: takeOf(ctx),
  }),
});
