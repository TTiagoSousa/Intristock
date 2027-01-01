import { NodeDefinition } from './nodeTypes';
import { GOOGLE_READ, googleAccountField } from './googleNode';

/**
 * Corre quando chega um email novo à conta Gmail escolhida (visto de minuto a minuto,
 * só os que chegam depois de ligar). Com `query` (uma pesquisa do Gmail, como
 * `from:faturas@x.pt has:attachment`) só os que batem; com `inboxOnly` só os que estão na
 * caixa de entrada. Dá o email em `email` (e em `item`), com o `externalId` `gmail:<id>`.
 */
export const triggerGmail: NodeDefinition = {
  type: 'trigger.gmail',
  category: 'trigger',
  app: 'gmail',
  ports: ['out'],
  trigger: 'gmail',
  permissions: GOOGLE_READ,
  config: [
    googleAccountField('gmail'),
    { key: 'query', kind: 'text', maxLength: 500 },
    { key: 'inboxOnly', kind: 'boolean', default: true },
  ],
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
