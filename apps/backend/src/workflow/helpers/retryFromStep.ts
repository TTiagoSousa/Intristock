import { Prisma } from 'src/generated/prisma/client/client';
import { ERROR_PORT, WorkflowGraph } from '../workflow.types';

interface OriginalStep {
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: string;
  port: string | null;
  input: unknown;
  output: unknown;
  error: string | null;
  waitUntil?: Date | null;
  startedAt: Date;
  finishedAt: Date | null;
}

const json = (value: unknown) =>
  value === null || value === undefined
    ? Prisma.JsonNull
    : (value as Prisma.InputJsonValue);

/**
 * O «Repetir a partir do passo que falhou», como no MyHomeLab: os passos que já tinham
 * corrido bem (ou que seguiram pela porta de erro) passam para a execução nova como
 * estavam — o motor dá-os por feitos, com as saídas deles — e a fila começa nos que
 * falharam (e no que ficou por correr numa cancelada). Só contam os nós que ainda
 * existem no desenho de agora. Sem nada por correr: null (corre-se tudo outra vez).
 */
export function retryFromStep(
  original: { pending: string[]; steps: OriginalStep[] },
  graph: WorkflowGraph,
): {
  pending: string[];
  steps: Prisma.CompanyWorkflowRunStepUncheckedCreateWithoutRunInput[];
} | null {
  const exists = new Set(graph.nodes.map((node) => node.id));
  const kept = new Map<string, OriginalStep>();
  const failed = new Set<string>();
  for (const step of original.steps ?? []) {
    if (!exists.has(step.nodeId)) continue;
    if (step.status === 'succeeded' || step.port === ERROR_PORT) {
      kept.set(step.nodeId, step);
      failed.delete(step.nodeId);
    } else if (step.status === 'failed' || step.status === 'interrupted') {
      if (!kept.has(step.nodeId)) failed.add(step.nodeId);
    }
  }
  const pending = [
    ...new Set([
      ...failed,
      ...(original.pending ?? []).filter(
        (id) => exists.has(id) && !kept.has(id),
      ),
    ]),
  ];
  if (!pending.length) return null;
  return {
    pending,
    steps: [...kept.values()].map((step) => ({
      nodeId: step.nodeId,
      nodeName: step.nodeName,
      nodeType: step.nodeType,
      status: step.status === 'succeeded' ? 'succeeded' : 'failed',
      port: step.port,
      input: json(step.input),
      output: json(step.output),
      error: step.error,
      startedAt: step.startedAt,
      finishedAt: step.finishedAt ?? step.startedAt,
    })),
  };
}
