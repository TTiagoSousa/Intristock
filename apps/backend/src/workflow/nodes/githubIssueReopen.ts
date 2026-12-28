import { githubNode, issueNumberOf } from './githubNode';

/** Reabre uma issue. */
export const githubIssueReopen = githubNode({
  type: 'github.issue_reopen',
  operation: 'issue.reopen',
  write: true,
  config: [
    {
      key: 'number',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 20,
    },
  ],
  params: (ctx) => ({ number: issueNumberOf(ctx) }),
});
