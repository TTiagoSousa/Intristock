import type {
  Workflow_Edge,
  Workflow_Node,
  Workflow_Settings,
  Workflow_Transfer,
} from '../../../../Hooks/Workflows/workflowTypes';

// Exportar e importar um workflow num ficheiro JSON: `{ name, graph, settings }`. O que
// se lê de um ficheiro passa por aqui antes de chegar ao desenho ou ao servidor.

export const EXPORT_FORMAT = 'intristock-workflow';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** O conteúdo do ficheiro (com o formato e a versão, para o reconhecer ao importar). */
export const buildExport = (
  name: string,
  nodes: Workflow_Node[],
  edges: Workflow_Edge[],
  settings?: Partial<Workflow_Settings>,
) => ({
  format: EXPORT_FORMAT,
  version: 1,
  name,
  graph: { nodes, edges },
  ...(settings ? { settings } : {}),
});

/** O nome do ficheiro: o do workflow sem acentos nem pontuação (`correr-as-regras.json`). */
export const exportFileName = (name: string) =>
  `${
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .toLowerCase() || 'workflow'
  }.json`;

const parseNode = (value: unknown, index: number): Workflow_Node | null => {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id || typeof value.type !== 'string') return null;
  const number = (raw: unknown, fallback: number) => (typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback);
  return {
    id: value.id,
    type: value.type,
    name: typeof value.name === 'string' ? value.name : value.type,
    config: isRecord(value.config) ? value.config : {},
    x: number(value.x, index * 280),
    y: number(value.y, 0),
  };
};

const parseEdge = (value: unknown): Workflow_Edge | null => {
  if (!isRecord(value) || typeof value.from !== 'string' || typeof value.to !== 'string') return null;
  const port = typeof value.port === 'string' && value.port ? value.port : 'out';
  return {
    id: typeof value.id === 'string' && value.id ? value.id : `${value.from}-${port}-${value.to}`,
    from: value.from,
    port,
    to: value.to,
  };
};

const parseSettings = (value: unknown): Partial<Workflow_Settings> | undefined => {
  if (!isRecord(value)) return undefined;
  const settings: Partial<Workflow_Settings> = {};
  if (typeof value.retentionDays === 'number') settings.retentionDays = value.retentionDays;
  if (value.onError === 'stop' || value.onError === 'continue') settings.onError = value.onError;
  return Object.keys(settings).length ? settings : undefined;
};

/**
 * Lê o texto de um ficheiro exportado: `{ name, graph: { nodes, edges }, settings }`
 * (ou os `nodes`/`edges` no topo). Os nós sem id ou sem tipo, os ids repetidos e as
 * ligações para nós que não existem ficam de fora; sem nenhum nó, não é um workflow.
 */
export const parseWorkflowImport = (text: string): Workflow_Transfer | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const graph = isRecord(parsed.graph) ? parsed.graph : parsed;
  if (!Array.isArray(graph.nodes)) return null;

  const nodes: Workflow_Node[] = [];
  graph.nodes.forEach((raw, index) => {
    const node = parseNode(raw, index);
    if (node && !nodes.some((item) => item.id === node.id)) nodes.push(node);
  });
  if (!nodes.length) return null;

  const ids = new Set(nodes.map((node) => node.id));
  const edges: Workflow_Edge[] = [];
  for (const raw of Array.isArray(graph.edges) ? graph.edges : []) {
    const edge = parseEdge(raw);
    if (!edge || !ids.has(edge.from) || !ids.has(edge.to) || edge.from === edge.to) continue;
    if (edges.some((item) => item.from === edge.from && item.port === edge.port && item.to === edge.to)) continue;
    edges.push(edge);
  }

  const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 120) : 'Workflow';
  const settings = parseSettings(parsed.settings);
  return { name, graph: { nodes, edges }, ...(settings ? { settings } : {}) };
};

/** Descarrega um objeto como um ficheiro JSON. */
export const downloadJson = (fileName: string, data: unknown) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};
