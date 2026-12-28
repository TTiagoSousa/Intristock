import { githubNode, takeOf } from './githubNode';

/** Os pull requests de um repositório, os mais recentes primeiro. */
export const githubPullsList = githubNode({
  type: 'github.pulls_list',
  operation: 'pulls.list',
  write: false,
  config: [
    {
      key: 'state',
      kind: 'select',
      options: ['open', 'closed', 'all'],
      default: 'open',
    },
    { key: 'take', kind: 'number', min: 1, max: 100, default: 20 },
  ],
  params: (ctx) => ({
    state: typeof ctx.config.state === 'string' ? ctx.config.state : 'open',
    take: takeOf(ctx),
  }),
});
