import { nodeDefinition } from '../nodes/nodeRegistry';
import { WorkflowNode } from '../workflow.types';
import { renderTemplate } from './renderTemplate';

/** O que se mostra como a entrada de um passo: a configuração e os campos com fichas já trocados. */
export function stepInput(node: WorkflowNode, data: Record<string, unknown>) {
  const definition = nodeDefinition(node.type);
  const rendered: Record<string, string> = {};
  for (const field of definition?.config ?? [])
    if (field.template && typeof node.config[field.key] === 'string')
      rendered[field.key] = renderTemplate(node.config[field.key], data);
  return { config: node.config, rendered };
}
