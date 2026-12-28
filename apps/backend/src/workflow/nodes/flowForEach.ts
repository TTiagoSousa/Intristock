import { MAX_FOR_EACH_ITEMS } from '../workflow.types';
import { configList } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Corre o ramo `item` uma vez por item da lista (cada uma é uma execução de dentro, com
 * `{{<este passo>.item}}` e `{{<este passo>.index}}`), até 100, no máximo em paralelo
 * do workflow, e espera por todas; depois segue por `out` com os resultados de cada uma
 * (`results`, pela ordem) e quantas falharam. Lista vazia: segue logo.
 */
export const flowForEach: NodeDefinition = {
  type: 'flow.for_each',
  category: 'flow',
  app: 'core',
  ports: ['item', 'out'],
  config: [
    {
      key: 'items',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 500,
    },
  ],
  run: (ctx) => {
    const items = configList(ctx, 'items');
    if (items.length > MAX_FOR_EACH_ITEMS)
      throw new Error(
        `A lista tem ${items.length} itens: um «Para cada» faz no máximo ${MAX_FOR_EACH_ITEMS}`,
      );
    if (!items.length)
      return Promise.resolve({
        port: 'out',
        output: { count: 0, results: [], failed: 0 },
      });
    return Promise.resolve({
      port: 'out',
      output: { count: items.length },
      children: { items },
    });
  },
};
