import { Prisma } from 'src/generated/prisma/client/client';
import { NewRun } from '../repositories/workflow-repository';
import { WorkflowGraph } from '../workflow.types';
import { capJson } from './capJson';
import { nextNodes } from './walkGraph';

/**
 * As execuções de um «Para cada», uma por item, em fila: o mesmo desenho, a começar nos
 * passos ligados à porta `item`, com o que a de cima já tinha (`seed`) e o item em
 * `{{<passo>.item}}`/`{{<passo>.index}}`. Cada uma tem a sua origem (as chaves das ações
 * não se pisam) e aponta para a de cima (`parentRunId`), que espera por todas.
 */
export function buildForEachRuns(
  run: {
    id: string;
    workflowId: string;
    companyId: string;
    triggeredById: string | null;
    triggerData: unknown;
  },
  graph: WorkflowGraph,
  nodeId: string,
  items: unknown[],
  data: Record<string, unknown>,
  originRunId: string,
  now = new Date(),
): NewRun[] {
  const start = nextNodes(graph, nodeId, 'item');
  const triggerData = (
    run.triggerData && typeof run.triggerData === 'object'
      ? run.triggerData
      : {}
  ) as Record<string, unknown>;
  // O que a de cima tinha, sem o que cada execução põe por si
  const shared = Object.fromEntries(
    Object.entries(data).filter(([key]) => key !== 'run' && key !== 'trigger'),
  );
  return items.map((item, index) => ({
    workflowId: run.workflowId,
    companyId: run.companyId,
    status: 'queued',
    trigger: 'for_each',
    triggeredById: run.triggeredById,
    triggerData: capJson({
      ...triggerData,
      originRunId: `${originRunId}:${nodeId}:${index}`,
      parent: { runId: run.id, nodeId, index },
    }) as Prisma.InputJsonObject,
    graph: graph as unknown as Prisma.InputJsonObject,
    pending: start,
    parentRunId: run.id,
    seed: capJson({
      ...shared,
      [nodeId]: { item, index, count: items.length },
    }),
    // Um milissegundo a mais em cada uma: a fila dá a vez pela ordem dos itens
    startedAt: new Date(now.getTime() + index),
  }));
}
