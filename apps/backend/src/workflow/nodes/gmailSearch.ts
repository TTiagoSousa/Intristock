import {
  getMessageOverview,
  listMessageRefs,
  MessageOverview,
} from 'src/google/clients/gmailClient';
import { configNumber, configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';
import { GOOGLE_READ, googleAccountField, googleToken } from './googleNode';

/** Os emails de uma pesquisa do Gmail (os mais recentes primeiro), até `limit`, sem o corpo. */
export const gmailSearch: NodeDefinition = {
  type: 'gmail.search',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  permissions: GOOGLE_READ,
  config: [
    googleAccountField('gmail'),
    { key: 'query', kind: 'text', template: true, maxLength: 500 },
    { key: 'limit', kind: 'number', default: 20, min: 1, max: 100 },
  ],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'gmail');
    const refs = await listMessageRefs(
      token,
      configText(ctx, 'query', 500),
      configNumber(ctx, 'limit', 20, 1, 100),
    );
    const emails: MessageOverview[] = [];
    for (const ref of refs) {
      ctx.signal.throwIfAborted();
      emails.push(await getMessageOverview(token, ref.id));
    }
    return { output: { emails, count: emails.length } };
  },
};
