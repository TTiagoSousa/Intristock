import { configText } from './nodeConfig';
import { githubNode, labelsOf } from './githubNode';

/** Abre uma issue (título, texto e etiquetas, com fichas). */
export const githubIssueCreate = githubNode({
  type: 'github.issue_create',
  operation: 'issue.create',
  write: true,
  config: [
    {
      key: 'title',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 256,
    },
    { key: 'body', kind: 'textarea', template: true, maxLength: 20000 },
    { key: 'labels', kind: 'labels', default: [] },
  ],
  params: (ctx) => {
    const title = configText(ctx, 'title', 256);
    if (!title) throw new Error('A issue ficou sem título');
    return {
      title,
      body: configText(ctx, 'body', 20000),
      labels: labelsOf(ctx),
    };
  },
});
