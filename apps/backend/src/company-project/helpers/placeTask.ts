export interface TaskSlot {
  id: string;
  position: number;
}

export interface TaskAnchor {
  /** Fica logo antes desta tarefa. */
  beforeId?: string | null;
  /** Fica logo a seguir a esta (quando não há beforeId). */
  afterId?: string | null;
}

/**
 * Onde fica uma tarefa arrastada na coluna, contando com todas as tarefas da coluna
 * (também as que o filtro esconde). Devolve a posição a meio dos vizinhos ou, quando
 * eles têm a mesma posição e não há meio, a ordem inteira para renumerar.
 * `siblings` são as tarefas da coluna, já por ordem.
 */
export function placeTask(
  siblings: TaskSlot[],
  movingId: string,
  anchor: TaskAnchor,
): { position: number } | { order: string[] } {
  const others = siblings.filter((task) => task.id !== movingId);
  const beforeIndex = anchor.beforeId
    ? others.findIndex((task) => task.id === anchor.beforeId)
    : -1;
  const afterIndex =
    beforeIndex < 0 && anchor.afterId
      ? others.findIndex((task) => task.id === anchor.afterId)
      : -1;
  const index =
    beforeIndex >= 0
      ? beforeIndex
      : afterIndex >= 0
        ? afterIndex + 1
        : others.length;

  const previous = others[index - 1];
  const next = others[index];
  if (!previous && !next) return { position: 1 };
  if (!previous) return { position: next.position - 1 };
  if (!next) return { position: previous.position + 1 };
  if (previous.position < next.position) {
    return { position: (previous.position + next.position) / 2 };
  }
  const order = others.map((task) => task.id);
  order.splice(index, 0, movingId);
  return { order };
}
