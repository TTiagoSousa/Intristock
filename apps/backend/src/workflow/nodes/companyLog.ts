import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Escreve uma linha no registo da execução (o nível e a mensagem, com fichas): fica na
 * saída do passo, no histórico das execuções, e não sai do workflow.
 */
export const companyLog: NodeDefinition = {
  type: 'company.log',
  category: 'company',
  app: 'company',
  ports: ['out'],
  config: [
    {
      key: 'level',
      kind: 'select',
      options: ['info', 'warning', 'error'],
      default: 'info',
      required: true,
    },
    {
      key: 'message',
      kind: 'textarea',
      template: true,
      required: true,
      maxLength: 4000,
    },
  ],
  run: (ctx) =>
    Promise.resolve({
      output: {
        level:
          ctx.config.level === 'warning' || ctx.config.level === 'error'
            ? ctx.config.level
            : 'info',
        message: configText(ctx, 'message', 4000),
        at: new Date().toISOString(),
      },
    }),
};
