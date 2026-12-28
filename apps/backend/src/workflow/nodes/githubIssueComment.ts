import { configText } from './nodeConfig';
import { githubNode, issueNumberOf } from './githubNode';

/** Comenta numa issue ou num PR. */
export const githubIssueComment = githubNode({
  type: 'github.issue_comment',
  operation: 'issue.comment',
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
      key: 'body',
      kind: 'textarea',
      template: true,
      required: true,
      maxLength: 20000,
    },
  ],
  params: (ctx) => {
    const body = configText(ctx, 'body', 20000);
    if (!body) throw new Error('O comentário ficou vazio');
    return { number: issueNumberOf(ctx), body };
  },
});
