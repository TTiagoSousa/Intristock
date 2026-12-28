import { configText } from './nodeConfig';
import { githubNode, takeOf } from './githubNode';

/** As últimas execuções do GitHub Actions (por estado e ramo). */
export const githubRunsList = githubNode({
  type: 'github.runs_list',
  operation: 'runs.list',
  write: false,
  config: [
    {
      key: 'status',
      kind: 'select',
      options: ['', 'success', 'failure', 'in_progress', 'queued', 'completed'],
      default: '',
    },
    { key: 'branch', kind: 'text', template: true, maxLength: 200 },
    { key: 'take', kind: 'number', min: 1, max: 100, default: 10 },
  ],
  params: (ctx) => ({
    status: typeof ctx.config.status === 'string' ? ctx.config.status : '',
    branch: configText(ctx, 'branch', 200),
    take: takeOf(ctx),
  }),
});
