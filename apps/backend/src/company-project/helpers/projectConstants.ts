// Os valores fixos dos projetos (campos `String` no schema, não enums do Prisma)

/** Os papéis num projeto: admin (definições, colunas, membros), member (tarefas), viewer (só vê). */
export const PROJECT_ROLES = ['admin', 'member', 'viewer'] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

/** Os grupos das colunas, pela ordem do quadro. */
export const STATE_GROUPS = [
  'backlog',
  'unstarted',
  'started',
  'waiting',
  'completed',
  'cancelled',
] as const;
export type StateGroup = (typeof STATE_GROUPS)[number];

/** As colunas que contam como fechadas: a tarefa ganha o `completedAt`. */
export const CLOSED_GROUPS: readonly string[] = ['completed', 'cancelled'];

export const TASK_PRIORITIES = [
  'none',
  'low',
  'medium',
  'high',
  'urgent',
] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const RELATION_KINDS = ['blocks', 'relates', 'duplicates'] as const;
export type RelationKind = (typeof RELATION_KINDS)[number];

/** Quem fez uma mudança: uma pessoa, um workflow ou o GitHub. */
export const TASK_ACTORS = ['user', 'workflow', 'github'] as const;
export type TaskActor = (typeof TASK_ACTORS)[number];
export type AutomationActor = Exclude<TaskActor, 'user'>;

/** Quantas cores há nos tokens `project-color-N` e `project-state-N`. */
export const PROJECT_COLORS = 8;
export const STATE_COLORS = 8;

export const TITLE_MAX = 300;
export const DESCRIPTION_MAX = 50_000;
export const COMMENT_MAX = 20_000;
export const LABEL_MAX = 40;
export const LABELS_MAX = 20;

/** As colunas de um projeto novo, com o grupo e a cor de cada uma. */
export const DEFAULT_STATES: {
  name: string;
  group: StateGroup;
  color: number;
}[] = [
  { name: 'Backlog', group: 'backlog', color: 0 },
  { name: 'Por fazer', group: 'unstarted', color: 1 },
  { name: 'Em curso', group: 'started', color: 2 },
  { name: 'Em revisão', group: 'waiting', color: 3 },
  { name: 'Feito', group: 'completed', color: 4 },
  { name: 'Cancelado', group: 'cancelled', color: 5 },
];
