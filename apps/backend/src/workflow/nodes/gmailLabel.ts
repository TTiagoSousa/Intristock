import {
  listLabels,
  loadLabelCache,
  modifyMessage,
  resolveLabelIds,
} from 'src/google/clients/gmailClient';
import { configText } from './nodeConfig';
import { NodeContext, NodeDefinition } from './nodeTypes';
import {
  GOOGLE_WRITE,
  googleAccountField,
  googleToken,
  requiredId,
} from './googleNode';

const fields = [
  googleAccountField('gmail'),
  {
    key: 'messageId',
    kind: 'text' as const,
    template: true,
    required: true,
    maxLength: 200,
  },
  {
    key: 'label',
    kind: 'text' as const,
    template: true,
    required: true,
    maxLength: 150,
  },
];

async function change(ctx: NodeContext, add: boolean) {
  const token = await googleToken(ctx, 'gmail');
  const messageId = requiredId(ctx, 'messageId', 'o id do email');
  const label = configText(ctx, 'label', 150);
  if (!label) throw new Error('Falta a etiqueta');
  let ids: string[];
  if (add)
    ids = await resolveLabelIds(
      token,
      label,
      'last_only',
      await loadLabelCache(token),
    );
  else {
    const found = (await listLabels(token)).find(
      (item) => item.name.toLowerCase() === label.toLowerCase(),
    );
    if (!found) return { output: { messageId, label, changed: false } };
    ids = [found.id];
  }
  ctx.signal.throwIfAborted();
  await modifyMessage(
    token,
    messageId,
    add ? { addLabelIds: ids } : { removeLabelIds: ids },
  );
  return { output: { messageId, label, changed: true } };
}

/** Põe uma etiqueta num email (cria-a se não existe; `Bancos/Revolut` cria o caminho). */
export const gmailAddLabel: NodeDefinition = {
  type: 'gmail.add_label',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: fields,
  run: (ctx) => change(ctx, true),
};

/** Tira uma etiqueta de um email (sem ela, nada muda). */
export const gmailRemoveLabel: NodeDefinition = {
  type: 'gmail.remove_label',
  category: 'gmail',
  app: 'gmail',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: fields,
  run: (ctx) => change(ctx, false),
};
