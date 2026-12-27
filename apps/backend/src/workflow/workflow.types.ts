// Os valores fixos dos workflows (campos `String`/`Json` no schema, não enums do Prisma)

/** Um nó do desenho: o tipo (do registo em `nodes/`), o nome que se vê e a configuração. */
export interface WorkflowNode {
  id: string;
  type: string;
  name: string;
  config: Record<string, unknown>;
  x: number;
  y: number;
}

/** Uma ligação: do nó `from`, pela porta `port` (out, yes, no, error), ao nó `to`. */
export interface WorkflowEdge {
  id: string;
  from: string;
  port: string;
  to: string;
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

/** A porta de erro: todos os nós menos os gatilhos a têm, ligada ou não. */
export const ERROR_PORT = 'error';

/** O que fazer com um erro num nó sem a porta de erro ligada. */
export const ON_ERROR = ['stop', 'continue'] as const;
export type OnError = (typeof ON_ERROR)[number];

export interface WorkflowSettings {
  /** Quantos dias se guardam as execuções acabadas (1 a 365, por omissão 30). */
  retentionDays: number;
  /** `stop`: a execução falha logo; `continue`: os outros ramos seguem e ela acaba falhada. */
  onError: OnError;
}

export const DEFAULT_RETENTION_DAYS = 30;
export const MAX_RETENTION_DAYS = 365;
export const MAX_PARALLEL = 10;

/** Os papéis num workflow, do que pode mais ao que pode menos. */
export const WORKFLOW_ROLES = ['owner', 'editor', 'runner', 'viewer'] as const;
export type WorkflowRole = (typeof WORKFLOW_ROLES)[number];

/** Os estados de uma execução e de um passo. */
export const RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled',
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export const FINISHED_STATUSES: RunStatus[] = [
  'succeeded',
  'failed',
  'cancelled',
];

/**
 * Os estados de um passo. `interrupted`: o servidor reiniciou a meio dele (nunca conta
 * como feito — o passo corre outra vez quando a execução continua).
 */
export const STEP_STATUSES = [
  'running',
  'succeeded',
  'failed',
  'skipped',
  'interrupted',
] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

export type RunTrigger = 'manual' | 'github' | 'retry';

/** No máximo tantas execuções em fila num workflow (à mão recusa-se; o gatilho espera). */
export const MAX_QUEUED_PER_WORKFLOW = 50;

/** Os limites do desenho. */
export const MAX_NODES = 100;
export const MAX_EDGES = 300;
export const NAME_MAX = 120;
export const NODE_NAME_MAX = 80;
export const DESCRIPTION_MAX = 2000;
/** O máximo de versões guardadas de cada workflow. */
export const MAX_VERSIONS = 30;
/** Um passo a mais do que isto numa execução é um desenho estragado. */
export const MAX_STEPS_PER_RUN = 500;
