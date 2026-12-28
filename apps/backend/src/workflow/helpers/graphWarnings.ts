import { isTriggerType } from '../nodes/nodeRegistry';
import { WorkflowGraph } from '../workflow.types';
import { tokenPattern } from './template/tokenPattern';

export interface GraphWarning {
  nodeId: string | null;
  /** O texto faz-se no ecrã (`workflows.warnings.<code>`). */
  code: 'unreachable' | 'for_each_no_item' | 'token_not_upstream' | 'no_steps';
  params: Record<string, unknown>;
}

/** Os textos de uma configuração (também dentro de listas e objetos). */
function* stringsOf(value: unknown, depth = 0): Generator<string> {
  if (depth > 5) return;
  if (typeof value === 'string') yield value;
  else if (Array.isArray(value))
    for (const item of value) yield* stringsOf(item, depth + 1);
  else if (value && typeof value === 'object')
    for (const item of Object.values(value)) yield* stringsOf(item, depth + 1);
}

/**
 * Os avisos do desenho (não impedem guardar nem ligar): passos a que não se chega a partir
 * do gatilho, um «Para cada» sem o ramo `item` ligado e fichas que leem um passo que não
 * vem antes (`{{n5.x}}` num passo que pode correr antes do n5, que fica vazia).
 */
export function graphWarnings(graph: WorkflowGraph): GraphWarning[] {
  const warnings: GraphWarning[] = [];
  const trigger = graph.nodes.find((node) => isTriggerType(node.type));
  if (graph.nodes.length <= 1)
    warnings.push({ nodeId: null, code: 'no_steps', params: {} });

  // Os de antes de cada nó (os antepassados, pelas ligações)
  const parents = new Map<string, string[]>();
  for (const edge of graph.edges)
    parents.set(edge.to, [...(parents.get(edge.to) ?? []), edge.from]);
  const ancestors = (id: string) => {
    const seen = new Set<string>();
    const queue = [...(parents.get(id) ?? [])];
    while (queue.length) {
      const current = queue.shift()!;
      if (seen.has(current)) continue;
      seen.add(current);
      queue.push(...(parents.get(current) ?? []));
    }
    return seen;
  };

  const ids = new Set(graph.nodes.map((node) => node.id));
  for (const node of graph.nodes) {
    if (node.id === trigger?.id) continue;
    const before = ancestors(node.id);
    if (trigger && !before.has(trigger.id))
      warnings.push({ nodeId: node.id, code: 'unreachable', params: {} });
    if (
      node.type === 'flow.for_each' &&
      !graph.edges.some((edge) => edge.from === node.id && edge.port === 'item')
    )
      warnings.push({ nodeId: node.id, code: 'for_each_no_item', params: {} });
    const reported = new Set<string>();
    for (const text of stringsOf(node.config))
      for (const match of text.matchAll(tokenPattern())) {
        const source = match[1].split('.')[0];
        if (!ids.has(source) || before.has(source) || reported.has(source))
          continue;
        reported.add(source);
        warnings.push({
          nodeId: node.id,
          code: 'token_not_upstream',
          params: { token: match[1], source },
        });
      }
  }
  return warnings;
}
