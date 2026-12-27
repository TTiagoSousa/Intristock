import { PROJECT_COLORS } from './projectConstants';

export interface ProjectLabel {
  name: string;
  color: number;
}

export interface ProjectSettings {
  /** A coluna onde entram as tarefas sem coluna (nula = a primeira). */
  defaultStateId: string | null;
  /** As etiquetas do projeto, com a cor (as tarefas podem ter outras). */
  labels: ProjectLabel[];
}

/** As definições guardadas no JSON do projeto, com o que faltar por omissão. */
export function readProjectSettings(value: unknown): ProjectSettings {
  const raw =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const labels = Array.isArray(raw.labels)
    ? raw.labels
        .filter(
          (item): item is { name: string; color?: unknown } =>
            !!item && typeof (item as { name?: unknown }).name === 'string',
        )
        .map((item) => ({
          name: item.name,
          color: Number.isInteger(item.color)
            ? Math.abs(item.color as number) % PROJECT_COLORS
            : 0,
        }))
    : [];
  return {
    defaultStateId:
      typeof raw.defaultStateId === 'string' ? raw.defaultStateId : null,
    labels,
  };
}
