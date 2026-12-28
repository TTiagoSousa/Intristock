import {
  ERROR_PORT,
  type Node_Type,
  type Workflow_Edge,
  type Workflow_Node,
} from '../../../../Hooks/Workflows/workflowTypes';
import { isTrigger } from './workflowFormat';

// As contas do desenho que não dependem do ecrã: as portas de um nó, o arrumar, o
// histórico do desfazer, onde cai um passo novo e o que está a montante de um passo.

export interface Graph {
  nodes: Workflow_Node[];
  edges: Workflow_Edge[];
}

/**
 * As portas de saída de um nó (sem a de erro), pela ordem do backend: com `portsFrom`,
 * uma por cada elemento da lista da configuração (um texto, ou `{ port }`), e depois as
 * do tipo (o «Outro» fica no fim), sem repetir.
 */
export const nodePorts = (node: Pick<Workflow_Node, 'config'>, type: Node_Type | undefined): string[] => {
  const fixed = type?.ports ?? ['out'];
  const ports: string[] = [];
  const list = type?.portsFrom ? node.config[type.portsFrom] : undefined;
  if (Array.isArray(list)) {
    for (const item of list) {
      const port =
        typeof item === 'string'
          ? item.trim()
          : item && typeof item === 'object' && typeof (item as { port?: unknown }).port === 'string'
            ? ((item as { port: string }).port ?? '').trim()
            : '';
      if (port && port !== ERROR_PORT && !fixed.includes(port) && !ports.includes(port)) ports.push(port);
    }
  }
  return [...ports, ...fixed];
};

/** As ligações que continuam a valer depois de um nó mudar de portas (a de erro fica sempre). */
export const keepValidEdges = (node: Workflow_Node, ports: string[], edges: Workflow_Edge[]) =>
  edges.filter((edge) => edge.from !== node.id || edge.port === ERROR_PORT || ports.includes(edge.port));

// --- arrumar ------------------------------------------------------------------

export const LAYOUT_COLUMN = 280;
export const LAYOUT_ROW = 110;

/**
 * Arruma da esquerda para a direita pela profundidade (o caminho mais comprido desde
 * o gatilho, ou desde os passos sem entrada); em cada coluna os passos ficam pela
 * ordem em que estavam (de cima para baixo), centrados na linha do gatilho. Os passos
 * soltos vão para a última coluna.
 */
export const autoLayout = (nodes: Workflow_Node[], edges: Workflow_Edge[]): Workflow_Node[] => {
  const ids = new Set(nodes.map((node) => node.id));
  const valid = edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to) && edge.from !== edge.to);
  const hasInput = new Set(valid.map((edge) => edge.to));
  const trigger = nodes.find((node) => isTrigger(node.type));
  const roots = trigger
    ? [trigger.id]
    : nodes.filter((node) => !hasInput.has(node.id) && valid.some((edge) => edge.from === node.id)).map((n) => n.id);

  const depth = new Map<string, number>(roots.map((id) => [id, 0]));
  // O desenho não tem ciclos (o `canConnect` não deixa); o limite protege de um desenho importado que os tenha
  for (let round = 0; round < nodes.length; round += 1) {
    let changed = false;
    for (const edge of valid) {
      const from = depth.get(edge.from);
      if (from === undefined) continue;
      if ((depth.get(edge.to) ?? -1) < from + 1) {
        depth.set(edge.to, from + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const lastColumn = depth.size ? Math.max(...depth.values()) + 1 : 0;
  const columnOf = (node: Workflow_Node) => depth.get(node.id) ?? lastColumn;
  const columns = new Map<number, string[]>();
  for (const node of [...nodes].sort((first, second) => first.y - second.y || first.x - second.x)) {
    const column = columnOf(node);
    columns.set(column, [...(columns.get(column) ?? []), node.id]);
  }
  return nodes.map((node) => {
    const members = columns.get(columnOf(node)) ?? [node.id];
    const row = members.indexOf(node.id);
    return {
      ...node,
      x: columnOf(node) * LAYOUT_COLUMN,
      y: Math.round((row - (members.length - 1) / 2) * LAYOUT_ROW),
    };
  });
};

// --- desfazer e refazer -------------------------------------------------------

export const HISTORY_LIMIT = 50;

export interface History {
  past: Graph[];
  future: Graph[];
}

export const EMPTY_HISTORY: History = { past: [], future: [] };

/** Guarda o desenho de agora antes de uma mudança (o refazer deixa de valer). */
export const pushHistory = (history: History, current: Graph, limit = HISTORY_LIMIT): History => ({
  past: [...history.past, current].slice(-limit),
  future: [],
});

/** Volta ao desenho de antes; o de agora passa para o refazer. */
export const undoHistory = (history: History, current: Graph, limit = HISTORY_LIMIT) => {
  const previous = history.past[history.past.length - 1];
  if (!previous) return null;
  return {
    graph: previous,
    history: { past: history.past.slice(0, -1), future: [current, ...history.future].slice(0, limit) },
  };
};

/** Refaz o que se desfez; o de agora volta para o desfazer. */
export const redoHistory = (history: History, current: Graph, limit = HISTORY_LIMIT) => {
  const next = history.future[0];
  if (!next) return null;
  return {
    graph: next,
    history: { past: [...history.past, current].slice(-limit), future: history.future.slice(1) },
  };
};

// --- passos novos ---------------------------------------------------------------

const NODE_SPAN_X = 240;
const NODE_SPAN_Y = 90;
const NODE_STEP_Y = 110;
export const NEW_NODE_GAP = 280;

/** Um sítio livre a partir de (x, y): desce até não tapar nenhum passo. */
export const freeSpot = (x: number, y: number, nodes: Workflow_Node[]) => {
  let spotY = y;
  while (nodes.some((node) => Math.abs(node.x - x) < NODE_SPAN_X && Math.abs(node.y - spotY) < NODE_SPAN_Y))
    spotY += NODE_STEP_Y;
  return { x, y: spotY };
};

/** O último passo do desenho (o mais à direita dos que ainda não seguem para nenhum). */
export const tailNode = (nodes: Workflow_Node[], edges: Workflow_Edge[]) => {
  const tails = nodes.filter((node) => !edges.some((edge) => edge.from === node.id && edge.port !== ERROR_PORT));
  return [...tails].sort((first, second) => second.x - first.x)[0] ?? nodes[nodes.length - 1];
};

/** Os passos a montante de um passo (os que lhe podem dar dados), do mais perto para o mais longe. */
export const ancestorsOf = (nodeId: string, nodes: Workflow_Node[], edges: Workflow_Edge[]) => {
  const found: string[] = [];
  const queue = [nodeId];
  while (queue.length) {
    const current = queue.shift()!;
    for (const edge of edges)
      if (edge.to === current && !found.includes(edge.from) && edge.from !== nodeId) {
        found.push(edge.from);
        queue.push(edge.from);
      }
  }
  return found.map((id) => nodes.find((node) => node.id === id)).filter((node): node is Workflow_Node => Boolean(node));
};

/** As chaves de primeiro nível de uma saída (para as fichas `{{nó.chave}}`). */
export const outputKeys = (output: unknown): string[] =>
  output && typeof output === 'object' && !Array.isArray(output) ? Object.keys(output as object) : [];
