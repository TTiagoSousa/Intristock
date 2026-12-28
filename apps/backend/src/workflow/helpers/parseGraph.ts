import { BadRequestException } from '@nestjs/common';
import {
  fieldsOf,
  isTriggerType,
  nodeDefinition,
  portsOf,
} from '../nodes/nodeRegistry';
import { fieldValueProblem } from './fieldValueProblem';
import {
  MAX_EDGES,
  MAX_NODES,
  NODE_NAME_MAX,
  WorkflowEdge,
  WorkflowGraph,
  WorkflowNode,
} from '../workflow.types';
import { hasCycle } from './walkGraph';

const ID = /^[\w-]{1,64}$/;

const textOf = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value : fallback;
/** O tamanho máximo da configuração de um nó (em JSON). */
const CONFIG_MAX = 60_000;

const fail = (message: string): never => {
  throw new BadRequestException(message);
};

const coordinate = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.round(Math.max(-100_000, Math.min(100_000, number)))
    : 0;
};

/**
 * O desenho que chega do ecrã, validado: ids únicos, tipos que existem, um só
 * gatilho, ligações entre nós que existem por portas que o nó tem, nenhuma a entrar
 * num gatilho, sem ciclos. Cada nó fica só com os campos conhecidos.
 */
export function parseGraph(
  rawNodes: unknown,
  rawEdges: unknown,
): WorkflowGraph {
  if (!Array.isArray(rawNodes) || !Array.isArray(rawEdges))
    fail('O desenho está estragado');
  const nodesIn = rawNodes as unknown[];
  const edgesIn = rawEdges as unknown[];
  if (nodesIn.length > MAX_NODES)
    fail(`Um workflow tem no máximo ${MAX_NODES} passos`);
  if (edgesIn.length > MAX_EDGES)
    fail(`Um workflow tem no máximo ${MAX_EDGES} ligações`);

  const nodes: WorkflowNode[] = [];
  for (const raw of nodesIn) {
    const node = (raw ?? {}) as Record<string, unknown>;
    const id = textOf(node.id);
    const type = textOf(node.type);
    if (!ID.test(id)) fail('Há um passo sem id');
    if (nodes.some((item) => item.id === id))
      fail('Há dois passos com o mesmo id');
    if (!nodeDefinition(type))
      fail(`O tipo de passo "${type.slice(0, 60)}" não existe`);
    const config =
      node.config &&
      typeof node.config === 'object' &&
      !Array.isArray(node.config)
        ? (node.config as Record<string, unknown>)
        : {};
    if (JSON.stringify(config).length > CONFIG_MAX)
      fail('A configuração de um passo é grande demais');
    const name =
      typeof node.name === 'string'
        ? node.name.trim().slice(0, NODE_NAME_MAX)
        : '';
    nodes.push({
      id,
      type,
      name: name || type,
      config,
      x: coordinate(node.x),
      y: coordinate(node.y),
    });
  }

  const triggers = nodes.filter((node) => isTriggerType(node.type));
  if (triggers.length !== 1) fail('Um workflow tem um gatilho, e só um');

  const edges: WorkflowEdge[] = [];
  for (const raw of edgesIn) {
    const edge = (raw ?? {}) as Record<string, unknown>;
    const from = nodes.find((node) => node.id === edge.from);
    const to = nodes.find((node) => node.id === edge.to);
    const port = textOf(edge.port, 'out');
    if (!from || !to) fail('Há uma ligação a um passo que não existe');
    if (from!.id === to!.id) fail('Um passo não liga a si próprio');
    if (isTriggerType(to!.type)) fail('Nada liga ao gatilho');
    if (!portsOf(from!.type, from!.config).includes(port))
      fail(`O passo "${from!.name}" não tem a saída "${port.slice(0, 20)}"`);
    if (
      edges.some(
        (item) =>
          item.from === from!.id && item.port === port && item.to === to!.id,
      )
    )
      continue;
    const id =
      typeof edge.id === 'string' && ID.test(edge.id)
        ? edge.id
        : `${from!.id}-${port}-${to!.id}`;
    edges.push({ id, from: from!.id, port, to: to!.id });
  }

  const graph = { nodes, edges };
  if (hasCycle(graph))
    fail('O desenho tem um ciclo: os passos só andam para a frente');
  return graph;
}

/** O gatilho do desenho (o `parseGraph` garante que há um). */
export const triggerOf = (graph: WorkflowGraph) =>
  graph.nodes.find((node) => isTriggerType(node.type)) ?? null;

export interface NodeProblem {
  nodeId: string;
  field: string;
}

/** Os campos obrigatórios em falta e os que não valem (um workflow com eles não se liga). */
export function nodeProblems(graph: WorkflowGraph): NodeProblem[] {
  const problems: NodeProblem[] = [];
  for (const node of graph.nodes) {
    const definition = nodeDefinition(node.type);
    if (!definition) continue;
    for (const field of fieldsOf(definition)) {
      // Um campo escondido (o `showIf` não bate) não conta
      if (
        field.showIf &&
        !field.showIf.equals.includes(
          node.config[field.showIf.key] ??
            definition.config.find((item) => item.key === field.showIf!.key)
              ?.default,
        )
      )
        continue;
      const value = node.config[field.key];
      const empty =
        value === undefined ||
        value === null ||
        (typeof value === 'string' && !value.trim()) ||
        (Array.isArray(value) && !value.length);
      if (field.required && empty) {
        problems.push({ nodeId: node.id, field: field.key });
        continue;
      }
      if (empty) continue;
      if (fieldValueProblem(field, value))
        problems.push({ nodeId: node.id, field: field.key });
    }
    for (const field of definition.validate?.(node.config) ?? [])
      if (
        !problems.some(
          (item) => item.nodeId === node.id && item.field === field,
        )
      )
        problems.push({ nodeId: node.id, field });
  }
  return problems;
}
