export interface ChildRun {
  id: string;
  status: string;
  error: string | null;
  result: unknown;
  triggerData: unknown;
}

const indexOf = (child: ChildRun) => {
  const parent = (child.triggerData as Record<string, unknown> | null)?.parent;
  const index =
    parent && typeof parent === 'object'
      ? (parent as Record<string, unknown>).index
      : undefined;
  return typeof index === 'number' ? index : Number.MAX_SAFE_INTEGER;
};

/** As de dentro de um passo (pelo `parent.nodeId` que cada uma guarda). */
export const childrenOfNode = (children: ChildRun[], nodeId: string) =>
  children.filter((child) => {
    const parent = (child.triggerData as Record<string, unknown> | null)
      ?.parent;
    return (
      parent &&
      typeof parent === 'object' &&
      (parent as Record<string, unknown>).nodeId === nodeId
    );
  });

/** A saída de um «Para cada» acabado: o resultado de cada item, pela ordem, e as que falharam. */
export function forEachResult(children: ChildRun[]) {
  const results = [...children]
    .sort((a, b) => indexOf(a) - indexOf(b))
    .map((child) => ({
      index: indexOf(child),
      runId: child.id,
      status: child.status,
      result: child.result ?? null,
      error: child.error,
    }));
  return {
    count: results.length,
    results,
    succeeded: results.filter((item) => item.status === 'succeeded').length,
    failed: results.filter((item) => item.status !== 'succeeded').length,
  };
}
