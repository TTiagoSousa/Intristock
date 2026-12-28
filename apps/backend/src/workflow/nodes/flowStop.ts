import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Acaba a execução aqui («Finalizado»): bem (`succeeded`), mal (`failed`, com a mensagem
 * como erro) ou a correr o workflow outra vez de início (`restart`, com os mesmos dados,
 * até ao `maxRestarts` das definições; não dentro de um «Para cada» nem de um
 * subworkflow). Os outros ramos que ainda iam correr ficam por correr. A mensagem é o
 * resultado que um subworkflow devolve.
 */
export const flowStop: NodeDefinition = {
  type: 'flow.stop',
  category: 'flow',
  app: 'core',
  ports: [],
  config: [
    {
      key: 'status',
      kind: 'select',
      options: ['succeeded', 'failed', 'restart'],
      default: 'succeeded',
      required: true,
    },
    { key: 'message', kind: 'textarea', template: true, maxLength: 2000 },
  ],
  run: (ctx) => {
    const status =
      ctx.config.status === 'failed' || ctx.config.status === 'restart'
        ? ctx.config.status
        : 'succeeded';
    const message = configText(ctx, 'message', 2000);
    return Promise.resolve({
      output: { status, message },
      stop: { status, message },
    });
  },
};
