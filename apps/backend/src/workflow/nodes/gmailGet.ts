import { getFullMessage } from 'src/google/clients/gmailClient';
import { NodeDefinition } from './nodeTypes';
import {
  GOOGLE_READ,
  googleAccountField,
  googleToken,
  requiredId,
} from './googleNode';

/** Um email inteiro: os cabeçalhos, o corpo em texto e a lista dos anexos. */
export const gmailGet: NodeDefinition = {
  type: 'gmail.get',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  permissions: GOOGLE_READ,
  config: [
    googleAccountField('gmail'),
    {
      key: 'messageId',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
  ],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'gmail');
    const email = await getFullMessage(
      token,
      requiredId(ctx, 'messageId', 'o id do email'),
    );
    return { output: { email } };
  },
};
