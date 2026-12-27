export interface QueueCandidate {
  workflowId: string;
  maxParallel: number;
  /** A execução mais antiga em fila deste workflow. */
  oldest: Date;
}

export interface QueueSlot {
  workflowId: string;
  /** Quantas em fila deste workflow podem começar já. */
  take: number;
}

/**
 * Quantas execuções em fila de cada workflow podem começar já: cada um até ao seu
 * `maxParallel` (contando as que já correm), os workflows por ordem da mais antiga em
 * fila e no máximo `cap` ao todo. Cada workflow só pede as vagas que tem, por isso um
 * com centenas em fila não tapa os outros.
 */
export function queueSlots(
  workflows: QueueCandidate[],
  running: Map<string, number>,
  cap: number,
): QueueSlot[] {
  const slots: QueueSlot[] = [];
  let left = cap;
  const ordered = [...workflows].sort(
    (a, b) => a.oldest.getTime() - b.oldest.getTime(),
  );
  for (const workflow of ordered) {
    if (left <= 0) break;
    const free =
      Math.max(1, workflow.maxParallel) -
      (running.get(workflow.workflowId) ?? 0);
    if (free <= 0) continue;
    const take = Math.min(free, left);
    slots.push({ workflowId: workflow.workflowId, take });
    left -= take;
  }
  return slots;
}
