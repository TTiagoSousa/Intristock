import {
  ERROR_PORT,
  type Node_Type,
  type Workflow_Edge,
  type Workflow_Node,
} from '../../../../Hooks/Workflows/workflowTypes';

// As medidas de um nó no quadro (em unidades do quadro, antes do zoom)
export const NODE_WIDTH = 210;
export const NODE_HEIGHT = 64;

export const isTrigger = (type: string) => type.startsWith('trigger.');

/** As portas de saída de um tipo (sem a de erro). */
export const outputPorts = (type: Node_Type | undefined) => type?.ports ?? ['out'];

/** A altura de um nó: cresce com as portas para elas não ficarem umas em cima das outras. */
export const nodeHeight = (portCount: number) => Math.max(NODE_HEIGHT, (portCount + 1) * 20);

/** Onde fica cada porta de um nó: as de saída à direita, a de erro em baixo, a entrada à esquerda. */
export const portPoint = (node: Workflow_Node, ports: string[], port: string) => {
  const height = nodeHeight(ports.length);
  if (port === ERROR_PORT) return { x: node.x + NODE_WIDTH / 2, y: node.y + height };
  const index = Math.max(0, ports.indexOf(port));
  return { x: node.x + NODE_WIDTH, y: node.y + (height * (index + 1)) / (ports.length + 1) };
};

export const inputPoint = (node: Workflow_Node, ports: string[] = ['out']) => ({
  x: node.x,
  y: node.y + nodeHeight(ports.length) / 2,
});

/** A curva de uma ligação: para a direita das portas normais, para baixo da de erro. */
export const edgePath = (from: { x: number; y: number }, to: { x: number; y: number }, down = false) => {
  const reach = Math.max(40, Math.abs(to.x - from.x) / 2);
  const first = down ? { x: from.x, y: from.y + reach } : { x: from.x + reach, y: from.y };
  const second = { x: to.x - reach, y: to.y };
  return `M ${from.x} ${from.y} C ${first.x} ${first.y}, ${second.x} ${second.y}, ${to.x} ${to.y}`;
};

/** Um id de nó que ainda não existe (`n1`, `n2`…). */
export const newNodeId = (nodes: Workflow_Node[]) => {
  let index = nodes.length + 1;
  while (nodes.some((node) => node.id === `n${index}`)) index += 1;
  return `n${index}`;
};

/** A configuração de um nó novo: os valores por omissão de cada campo. */
export const defaultConfig = (type: Node_Type | undefined): Record<string, unknown> =>
  Object.fromEntries(
    (type?.config ?? []).filter((field) => field.default !== undefined).map((field) => [field.key, field.default]),
  );

/** Se uma ligação nova vale: não a si próprio, não ao gatilho, não repetida e sem fazer um ciclo. */
export const canConnect = (nodes: Workflow_Node[], edges: Workflow_Edge[], from: string, port: string, to: string) => {
  if (from === to) return false;
  const target = nodes.find((node) => node.id === to);
  if (!target || isTrigger(target.type)) return false;
  if (edges.some((edge) => edge.from === from && edge.port === port && edge.to === to)) return false;
  // Do destino não se pode voltar à origem
  const seen = new Set<string>();
  const queue = [to];
  while (queue.length) {
    const current = queue.shift()!;
    if (current === from) return false;
    for (const edge of edges)
      if (edge.from === current && !seen.has(edge.to)) {
        seen.add(edge.to);
        queue.push(edge.to);
      }
  }
  return true;
};

/** As fichas que um gatilho dá aos campos com `{{…}}`. */
export const templateTokens = (triggerType: string | undefined): string[] => {
  const item = ['item.title', 'item.number', 'item.url', 'item.body', 'item.author', 'item.labels'];
  if (triggerType === 'trigger.github.issue_opened')
    return ['issue.title', 'issue.url', 'issue.number', ...item, 'repository.fullName', 'externalId'];
  if (triggerType === 'trigger.github.pr_opened')
    return ['pr.title', 'pr.url', 'pr.number', 'pr.headRef', ...item, 'repository.fullName', 'externalId'];
  return ['run.id'];
};

/** A duração entre duas datas, curta (`3,2 s`, `4 min`). */
export const durationText = (from: string, to: string | null, locale: string) => {
  if (!to) return '';
  const ms = Math.max(0, new Date(to).getTime() - new Date(from).getTime());
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(ms / 1000)} s`;
  return `${Math.round(ms / 60_000)} min`;
};

export const dateTimeText = (value: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value));

/** A chave dos textos de um tipo (`trigger.github.issue_opened` → `trigger_github_issue_opened`). */
export const typeKey = (type: string) => type.replace(/\./g, '_');
