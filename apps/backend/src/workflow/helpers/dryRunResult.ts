import { NodeDefinition } from '../nodes/nodeTypes';
import { WorkflowNode } from '../workflow.types';

/**
 * O que um passo que escreve (`sideEffects`) devolve numa simulação, sem correr: o que
 * faria (a configuração com as fichas trocadas) e a primeira porta, marcado `simulated`.
 */
export function dryRunResult(
  node: WorkflowNode,
  definition: NodeDefinition,
  render: (template: unknown) => string,
) {
  const config = Object.fromEntries(
    Object.entries(node.config).map(([key, value]) => [
      key,
      typeof value === 'string' && value.includes('{{') ? render(value) : value,
    ]),
  );
  return {
    port: definition.ports[0] ?? null,
    output: { simulated: true, wouldRun: node.type, config },
  };
}
