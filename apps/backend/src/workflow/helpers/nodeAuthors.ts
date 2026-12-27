import { WorkflowGraph, WorkflowNode } from '../workflow.types';

/** Quem guardou cada passo como está (`settings.nodeAuthors`: id do nó → id da conta). */
export function readNodeAuthors(settings: unknown): Record<string, string> {
  const raw =
    settings && typeof settings === 'object'
      ? (settings as Record<string, unknown>).nodeAuthors
      : null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

/** Se o que o passo faz mudou (o tipo ou a configuração; o nome e o sítio não contam). */
export function nodeChanged(
  previous: WorkflowNode | undefined,
  node: WorkflowNode,
): boolean {
  return (
    !previous ||
    previous.type !== node.type ||
    JSON.stringify(previous.config) !== JSON.stringify(node.config)
  );
}

/**
 * Os autores depois de guardar: um passo novo ou mudado fica de quem guarda; um igual
 * fica de quem já o tinha (sem registo, de `fallback`, quem guardou a última versão).
 */
export function nextNodeAuthors(
  previous: WorkflowGraph,
  graph: WorkflowGraph,
  authors: Record<string, string>,
  userId: string,
  fallback: string,
): Record<string, string> {
  const before = new Map(previous.nodes.map((node) => [node.id, node]));
  return Object.fromEntries(
    graph.nodes.map((node) => [
      node.id,
      nodeChanged(before.get(node.id), node)
        ? userId
        : (authors[node.id] ?? fallback),
    ]),
  );
}
