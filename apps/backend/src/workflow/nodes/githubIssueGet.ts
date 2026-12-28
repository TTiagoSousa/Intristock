import { githubNode, issueNumberOf } from './githubNode';

/** Uma issue pelo número. */
export const githubIssueGet = githubNode({
  type: 'github.issue_get',
  operation: 'issue.get',
  write: false,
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
