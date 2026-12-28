import { WorkflowGraph } from '../workflow.types';
import { triggerOf } from './parseGraph';

/**
 * O que faz um gatilho recomeçar: o tipo, o repositório, a coluna e o horário. Mudar um
 * deles num workflow ligado começa outra vez de agora (não vai buscar as issues antigas
 * do novo, nem as tarefas que entraram antes na coluna) e calcula a próxima volta.
 */
export function triggerKey(graph: WorkflowGraph): string {
  const trigger = triggerOf(graph);
  if (!trigger) return '';
  const repositoryId =
    typeof trigger.config.repositoryId === 'string'
      ? trigger.config.repositoryId
      : '';
  const part = (key: string) =>
    typeof trigger.config[key] === 'string' ? (trigger.config[key] as string) : '';
  const schedule = ['mode', 'days', 'times', 'cron', 'amount', 'unit']
    .map((key) => JSON.stringify(trigger.config[key] ?? null))
    .join(',');
  return `${trigger.type}|${repositoryId}|${part('projectId')}|${part('stateId')}|${schedule}`;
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
