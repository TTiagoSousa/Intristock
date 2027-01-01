import { WorkflowGraph } from '../workflow.types';
import { triggerOf } from './parseGraph';

/**
 * O que faz um gatilho recomeçar: o tipo, a coluna, a conta do Gmail (e a pesquisa) e o horário. Mudar um deles num
 * workflow ligado começa outra vez de agora (não vai buscar as tarefas que entraram antes
 * na coluna) e calcula a próxima volta.
 */
export function triggerKey(graph: WorkflowGraph): string {
  const trigger = triggerOf(graph);
  if (!trigger) return '';
  const part = (key: string) =>
    typeof trigger.config[key] === 'string' ? (trigger.config[key] as string) : '';
  const schedule = [
    'mode',
    'days',
    'times',
    'cron',
    'amount',
    'unit',
    'query',
    'inboxOnly',
  ]
    .map((key) => JSON.stringify(trigger.config[key] ?? null))
    .join(',');
  return `${trigger.type}|${part('projectId')}|${part('stateId')}|${part('connectionId')}|${schedule}`;
}
