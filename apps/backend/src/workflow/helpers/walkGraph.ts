import { WorkflowGraph } from '../workflow.types';

/** Os nós a que se chega de `nodeId` pela porta `port`, pela ordem das ligações. */
export function nextNodes(
  graph: WorkflowGraph,
  nodeId: string,
  port: string,
): string[] {
  const targets: string[] = [];
  for (const edge of graph.edges)
    if (
      edge.from === nodeId &&
      edge.port === port &&
      !targets.includes(edge.to)
    )
      targets.push(edge.to);
  return targets;
}

/** Se a porta tem alguma ligação. */
export const isPortConnected = (
  graph: WorkflowGraph,
  nodeId: string,
  port: string,
) => graph.edges.some((edge) => edge.from === nodeId && edge.port === port);

/** Os nós a que se chega a partir destes (por todas as ligações). */
function reachableFrom(graph: WorkflowGraph, starts: string[]) {
  const seen = new Set<string>();
  const queue = [...starts];
  while (queue.length) {
    const current = queue.shift()!;
    for (const edge of graph.edges) {
      if (edge.from !== current || seen.has(edge.to)) continue;
      seen.add(edge.to);
      queue.push(edge.to);
    }
  }
  return seen;
}

/**
 * O próximo nó da fila que pode correr. Um nó com vários pais espera enquanto algum
 * deles ainda pode correr (está na fila ou chega-se a ele a partir da fila): é a junção,
 * que corre uma vez. Se todos estiverem à espera uns dos outros, corre o primeiro (nunca
 * fica preso). Os de `blocked` (à espera de uma hora ou de outras execuções) não correm
 * mas contam como por correr; sem nenhum que possa, null.
 */
export function nextRunnable(
  graph: WorkflowGraph,
  pending: string[],
  done: Set<string>,
  blocked: Set<string> = new Set(),
): string | null {
  const candidates = pending.filter((id) => !blocked.has(id));
  if (!candidates.length) return null;
  for (const nodeId of candidates) {
    const parents = [
      ...new Set(
        graph.edges
          .filter((edge) => edge.to === nodeId)
          .map((edge) => edge.from),
      ),
    ];
    if (parents.length < 2) return nodeId;
    const others = pending.filter((id) => id !== nodeId);
    const possible = reachableFrom(graph, others);
    const waiting = parents.some(
      (parent) =>
        !done.has(parent) && (others.includes(parent) || possible.has(parent)),
    );
    if (!waiting) return nodeId;
  }
  return candidates[0];
}

/**
 * A fila depois de um nó acabar: sai ele e entram os seguintes da porta por onde saiu
 * (os que já correram ou já estão na fila não entram outra vez).
 */
export function advancePending(
  graph: WorkflowGraph,
  pending: string[],
  done: Set<string>,
  nodeId: string,
  port: string | null,
): string[] {
  const rest = pending.filter((id) => id !== nodeId);
  if (!port) return rest;
  for (const next of nextNodes(graph, nodeId, port))
    if (!done.has(next) && !rest.includes(next)) rest.push(next);
  return rest;
}

/** Se o desenho tem um ciclo (um workflow corre sempre para a frente). */
export function hasCycle(graph: WorkflowGraph): boolean {
  const state = new Map<string, 1 | 2>();
  const visit = (id: string): boolean => {
    if (state.get(id) === 1) return true;
    if (state.get(id) === 2) return false;
    state.set(id, 1);
    for (const edge of graph.edges)
      if (edge.from === id && visit(edge.to)) return true;
    state.set(id, 2);
    return false;
  };
  return graph.nodes.some((node) => visit(node.id));
}
