import { ERROR_PORT } from '../workflow.types';
import { NodeDefinition } from './nodeTypes';
import { triggerManual } from './triggerManual';
import { triggerGithubIssueOpened } from './triggerGithubIssueOpened';
import { triggerGithubPrOpened } from './triggerGithubPrOpened';
import { condition } from './condition';
import { projectCreateTask } from './projectCreateTask';
import { projectMoveTask } from './projectMoveTask';
import { projectComment } from './projectComment';

/**
 * Todos os tipos de nó. Uma app nova junta aqui os seus (cada um num ficheiro, com o
 * tipo, a categoria, as portas, os campos e o `run`); a paleta do ecrã lê esta lista em
 * `GET /company/:id/workflows/nodes`.
 */
export const NODE_DEFINITIONS: NodeDefinition[] = [
  triggerManual,
  triggerGithubIssueOpened,
  triggerGithubPrOpened,
  condition,
  projectCreateTask,
  projectMoveTask,
  projectComment,
];

const BY_TYPE = new Map(NODE_DEFINITIONS.map((node) => [node.type, node]));

export const nodeDefinition = (type: string): NodeDefinition | undefined =>
  BY_TYPE.get(type);

export const isTriggerType = (type: string) =>
  BY_TYPE.get(type)?.category === 'trigger';

/** As portas por onde um nó pode ligar (com a de erro, menos nos gatilhos). */
export function portsOf(type: string): string[] {
  const definition = BY_TYPE.get(type);
  if (!definition) return [];
  return definition.category === 'trigger'
    ? definition.ports
    : [...definition.ports, ERROR_PORT];
}

/** O registo como vai para o ecrã (sem o `run`). */
export function registryView() {
  return NODE_DEFINITIONS.map((node) => ({
    type: node.type,
    category: node.category,
    app: node.app,
    ports: node.ports,
    errorPort: node.category !== 'trigger',
    trigger: node.trigger ?? null,
    config: node.config,
  }));
}
