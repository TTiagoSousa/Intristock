import { buildRawEmail, sendRawEmail } from 'src/google/clients/gmailClient';
import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';
import { GOOGLE_WRITE, googleAccountField, googleToken } from './googleNode';

/** Envia um email de texto pela conta escolhida. */
export const gmailSend: NodeDefinition = {
  type: 'gmail.send',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('gmail'),
    { key: 'to', kind: 'text', template: true, required: true, maxLength: 500 },
    { key: 'cc', kind: 'text', template: true, maxLength: 500 },
    {
      key: 'subject',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 300,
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
    const to = configText(ctx, 'to', 500);
    if (!to) throw new Error('O email ficou sem destinatário');
    const token = await googleToken(ctx, 'gmail');
    ctx.signal.throwIfAborted();
    const sent = await sendRawEmail(
      token,
      buildRawEmail({
        to,
        cc: configText(ctx, 'cc', 500) || undefined,
        subject: configText(ctx, 'subject', 300),
        text: configText(ctx, 'body', 20000),
      }),
    );
    return { output: { id: sent.id, threadId: sent.threadId, to } };
  },
};
