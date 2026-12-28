import { NodeDefinition } from './nodeTypes';

/**
 * Junta os ramos: corre uma vez, depois de todos os que lá chegam (os que não correram
 * não contam), e dá as saídas de cada um (`inputs`, pelo id do passo), as juntas
 * (`merged`, as de depois por cima) e quantos chegaram.
 */
export const flowMerge: NodeDefinition = {
  type: 'flow.merge',
  category: 'flow',
  app: 'core',
  ports: ['out'],
  config: [],
  run: (ctx) => {
    const parents = [
      ...new Set(
        ctx.graph.edges
          .filter((edge) => edge.to === ctx.node.id)
          .map((edge) => edge.from),
      ),
    ];
    const inputs: Record<string, unknown> = {};
    let merged: Record<string, unknown> = {};
    for (const parent of parents) {
      const output = ctx.data[parent];
      if (output === undefined) continue;
      inputs[parent] = output;
      if (output && typeof output === 'object' && !Array.isArray(output))
        merged = { ...merged, ...(output as Record<string, unknown>) };
    }
    return Promise.resolve({
      output: { inputs, merged, arrived: Object.keys(inputs).length },
    });
  },
};
