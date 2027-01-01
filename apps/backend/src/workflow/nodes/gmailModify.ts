import { modifyMessage, trashMessage } from 'src/google/clients/gmailClient';
import { configFlag } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';
import {
  GOOGLE_WRITE,
  googleAccountField,
  googleToken,
  requiredId,
} from './googleNode';

const messageField = {
  key: 'messageId',
  kind: 'text' as const,
  template: true,
  required: true,
  maxLength: 200,
};

/** Marca um email como lido (ou, com `unread`, por ler). */
export const gmailMarkRead: NodeDefinition = {
  type: 'gmail.mark_read',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('gmail'),
    messageField,
    { key: 'unread', kind: 'boolean', default: false },
  ],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'gmail');
    const messageId = requiredId(ctx, 'messageId', 'o id do email');
    const unread = configFlag(ctx, 'unread');
    await modifyMessage(
      token,
      messageId,
      unread ? { addLabelIds: ['UNREAD'] } : { removeLabelIds: ['UNREAD'] },
    );
    return { output: { messageId, unread } };
  },
};

/** Tira um email da caixa de entrada (fica em «Todos os emails»). */
export const gmailArchive: NodeDefinition = {
  type: 'gmail.archive',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [googleAccountField('gmail'), messageField],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'gmail');
    const messageId = requiredId(ctx, 'messageId', 'o id do email');
    await modifyMessage(token, messageId, { removeLabelIds: ['INBOX'] });
    return { output: { messageId } };
  },
};

/** Põe um email no lixo (o Gmail guarda-o 30 dias; não é apagar de vez). */
export const gmailTrash: NodeDefinition = {
  type: 'gmail.trash',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [googleAccountField('gmail'), messageField],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'gmail');
    const messageId = requiredId(ctx, 'messageId', 'o id do email');
    await trashMessage(token, messageId);
    return { output: { messageId } };
  },
};
