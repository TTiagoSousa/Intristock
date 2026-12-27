import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';

type RunRow = Awaited<
  ReturnType<PrismaWorkflowRepository['findRuns']>
>['rows'][number];

/** O título de uma execução: a issue ou o PR que a trouxe, se houver. */
const subjectOf = (triggerData: unknown) => {
  const data = (triggerData ?? {}) as Record<string, unknown>;
  const item = data.item as
    | { title?: unknown; number?: unknown; url?: unknown }
    | undefined;
  if (!item || typeof item.title !== 'string') return null;
  return {
    title: item.title,
    number: typeof item.number === 'number' ? item.number : null,
    url: typeof item.url === 'string' ? item.url : null,
  };
};

/** Uma linha da lista das execuções (sem os passos). */
export function runListView(row: RunRow) {
  return {
    id: row.id,
    workflow: row.workflow,
    status: row.status,
    trigger: row.trigger,
    error: row.error,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    triggeredBy: row.triggeredBy,
    subject: subjectOf(row.triggerData),
    steps: row._count.steps,
  };
}
