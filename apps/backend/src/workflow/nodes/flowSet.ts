import { configFields } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Guarda valores com nome (`fields`, cada um com fichas): os passos seguintes leem-nos
 * em `{{<este passo>.<nome>}}`. Um valor que é só uma ficha fica como está (uma lista).
 */
export const flowSet: NodeDefinition = {
  type: 'flow.set',
  category: 'flow',
  app: 'core',
  ports: ['out'],
  config: [{ key: 'fields', kind: 'fields', required: true, default: [] }],
  run: (ctx) => Promise.resolve({ output: configFields(ctx, 'fields') }),
};
