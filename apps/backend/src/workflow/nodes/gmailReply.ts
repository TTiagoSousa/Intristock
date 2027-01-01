import {
  buildRawEmail,
  getFullMessage,
  sendRawEmail,
} from 'src/google/clients/gmailClient';
import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';
import {
  GOOGLE_WRITE,
  googleAccountField,
  googleToken,
  requiredId,
} from './googleNode';

/** Responde a um email na mesma conversa (a quem o enviou, ou ao Reply-To). */
export const gmailReply: NodeDefinition = {
  type: 'gmail.reply',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('gmail'),
    {
      key: 'messageId',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
    {
      key: 'body',
      kind: 'textarea',
      template: true,
      required: true,
      maxLength: 20000,
    },
  ],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'gmail');
    const original = await getFullMessage(
      token,
      requiredId(ctx, 'messageId', 'o id do email'),
    );
    const subject = /^re:/i.test(original.subject)
      ? original.subject
      : `Re: ${original.subject}`;
    ctx.signal.throwIfAborted();
    const sent = await sendRawEmail(
      token,
      buildRawEmail({
        to: original.replyTo || original.from,
        subject,
        text: configText(ctx, 'body', 20000),
        inReplyTo: original.messageId || undefined,
        references:
          [original.references, original.messageId].filter(Boolean).join(' ') ||
          undefined,
      }),
      original.threadId,
    );
    return {
      output: {
        id: sent.id,
        threadId: sent.threadId,
        to: original.replyTo || original.from,
      },
    };
  },
};
