import { WorkflowGraph } from '../workflow.types';
import { triggerOf } from './parseGraph';

/**
 * O que faz um gatilho recomeçar: o tipo e o repositório. Mudar um deles num workflow
 * ligado começa outra vez de agora (não vai buscar as issues antigas do novo).
 */
export function triggerKey(graph: WorkflowGraph): string {
  const trigger = triggerOf(graph);
  if (!trigger) return '';
  const repositoryId =
    typeof trigger.config.repositoryId === 'string'
      ? trigger.config.repositoryId
      : '';
  return `${trigger.type}|${repositoryId}`;
}

/** O repositório do gatilho do GitHub (ou null num gatilho à mão). */
export function triggerRepositoryOf(graph: WorkflowGraph): string | null {
  const trigger = triggerOf(graph);
  const repositoryId = trigger?.config.repositoryId;
  return trigger?.type.startsWith('trigger.github.') &&
    typeof repositoryId === 'string' &&
    repositoryId
    ? repositoryId
    : null;
}
