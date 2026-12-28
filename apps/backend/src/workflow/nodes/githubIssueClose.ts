import { githubNode, issueNumberOf } from './githubNode';

/** Fecha uma issue (feita ou não planeada). */
export const githubIssueClose = githubNode({
  type: 'github.issue_close',
  operation: 'issue.close',
  write: true,
  config: [
    {
      key: 'number',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 20,
    },
    {
      key: 'reason',
      kind: 'select',
      options: ['completed', 'not_planned'],
      default: 'completed',
    },
  ],
  params: (ctx) => ({
    number: issueNumberOf(ctx),
    reason: ctx.config.reason === 'not_planned' ? 'not_planned' : 'completed',
  }),
});
