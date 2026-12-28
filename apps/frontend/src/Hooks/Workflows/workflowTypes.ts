// Os workflows de uma empresa (módulo `workflows`), como o backend os devolve

export type Workflow_Role = 'owner' | 'editor' | 'runner' | 'viewer';
export const WORKFLOW_ROLES: Workflow_Role[] = ['owner', 'editor', 'runner', 'viewer'];

/** `waiting`: um passo de espera (o `wait`) ou um subworkflow que ainda não acabou. */
export type Run_Status = 'queued' | 'running' | 'waiting' | 'succeeded' | 'failed' | 'cancelled';
export const RUN_STATUSES: Run_Status[] = ['queued', 'running', 'succeeded', 'failed', 'cancelled'];

/** `interrupted`: o servidor reiniciou a meio do passo (corre outra vez quando a execução continua). */
export type Step_Status = 'running' | 'waiting' | 'succeeded' | 'failed' | 'skipped' | 'interrupted';

export const ERROR_PORT = 'error';

export interface Workflow_Node {
  id: string;
  type: string;
  name: string;
  config: Record<string, unknown>;
  x: number;
  y: number;
}

export interface Workflow_Edge {
  id: string;
  from: string;
  port: string;
  to: string;
}

export interface Workflow_Settings {
  retentionDays: number;
  onError: 'stop' | 'continue';
}

export interface Workflow_User {
  id: string;
  fullName: string;
  email: string;
}

export interface Workflow_Last_Run {
  id: string;
  status: Run_Status;
  startedAt: string;
  finishedAt: string | null;
}

export interface Workflow_Summary {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  software: { id: string; name: string } | null;
  project: { id: string; name: string } | null;
  trigger: string | null;
  steps: number;
  lastRun: Workflow_Last_Run | null;
  role: Workflow_Role;
  updatedAt: string;
}

export interface Workflow_Member {
  id: string;
  role: Workflow_Role;
  user: Workflow_User;
  createdAt: string;
}

export interface Workflow_Detail {
  id: string;
  companyId: string;
  name: string;
  description: string;
  enabled: boolean;
  software: { id: string; name: string } | null;
  project: { id: string; name: string } | null;
  nodes: Workflow_Node[];
  edges: Workflow_Edge[];
  maxParallel: number;
  settings: Workflow_Settings;
  problems: { nodeId: string; field: string }[];
  /** Os avisos do desenho (um passo solto, um ciclo, uma porta sem ligação…): não impedem guardar. */
  warnings?: Graph_Warning[];
  /** A próxima volta de um gatilho com horário (`schedule`, `interval`). */
  nextRunAt?: string | null;
  /** O aviso do gatilho (`queue_full`: a fila estava cheia e o gatilho espera). */
  triggerWarning: { kind: string; limit: number | null; at: string | null } | null;
  createdBy: Workflow_User;
  createdAt: string;
  updatedAt: string;
  lastRun: Workflow_Last_Run | null;
  members: Workflow_Member[];
  role: Workflow_Role;
  can: { edit: boolean; run: boolean; history: boolean; manage: boolean };
}

/** Os tipos de campo (o mesmo que o `ConfigFieldKind` do backend, `workflow/nodes/nodeTypes.ts`). */
export type Config_Field_Kind =
  | 'text'
  | 'textarea'
  | 'select'
  | 'repository'
  | 'project'
  | 'state'
  | 'labels'
  | 'priority'
  | 'number'
  | 'boolean'
  | 'json'
  | 'duration'
  | 'times'
  | 'days'
  | 'cron'
  | 'fields'
  | 'rules'
  | 'cases'
  | 'workflow'
  | 'users'
  | 'githubRepo'
  | 'model'
  | 'categories';

export interface Config_Field {
  key: string;
  kind: Config_Field_Kind;
  required?: boolean;
  options?: string[];
  template?: boolean;
  default?: unknown;
  dependsOn?: string;
  maxLength?: number;
  /** Num `number`: os limites. */
  min?: number;
  max?: number;
  /** Só se mostra quando o campo `key` tem um destes valores. */
  showIf?: { key: string; equals: unknown[] };
}

/** Os grupos da paleta, por esta ordem. */
export type Node_Category = 'trigger' | 'flow' | 'company' | 'projects' | 'github' | 'ai';
export const NODE_CATEGORIES: Node_Category[] = ['trigger', 'flow', 'company', 'projects', 'github', 'ai'];

export type Node_App = 'core' | 'company' | 'projects' | 'github' | 'ai';

export interface Node_Type {
  type: string;
  category: Node_Category;
  app: Node_App;
  ports: string[];
  errorPort: boolean;
  /** A chave da configuração cuja lista dá portas a mais (os casos de um `switch`, as categorias). */
  portsFrom?: string;
  trigger: string | null;
  /** Escreve fora do workflow (uma tarefa, um aviso, o GitHub): numa simulação finge-se. */
  sideEffects?: boolean;
  config: Config_Field[];
}

/** Um aviso do desenho, do backend (o texto faz-se no ecrã por `workflows.warnings.<code>`). */
export interface Graph_Warning {
  nodeId?: string | null;
  code?: string;
  message?: string;
  params?: Record<string, unknown>;
}

export interface Workflow_Options {
  repositories: { id: string; fullName: string; softwareId: string | null; watched: boolean; pollMinutes: number }[];
  projects: {
    id: string;
    name: string;
    identifier: string;
    softwareId: string | null;
    states: { id: string; name: string; group: string }[];
  }[];
  software: { id: string; name: string }[];
  users: Workflow_User[];
  ownerId: string;
  /** Os outros workflows da empresa (o campo `workflow`, um subworkflow). */
  workflows?: { id: string; name: string }[];
  /** Os membros da empresa (o campo `users`). */
  members?: { id: string; name?: string; fullName?: string; email?: string | null }[];
  /** Os repositórios ligados ao GitHub (o campo `githubRepo`). */
  githubRepos?: { id: string; fullName: string }[];
}

export interface Run_Summary {
  id: string;
  workflow: { id: string; name: string };
  status: Run_Status;
  trigger: string;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  triggeredBy: Workflow_User | null;
  subject: { title: string; number: number | null; url: string | null } | null;
  steps: number;
}

export interface Run_Page {
  runs: Run_Summary[];
  total: number;
  page: number;
  take: number;
}

export interface Run_Step {
  id: string;
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: Step_Status;
  port: string | null;
  input: unknown;
  output: unknown;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  /** Um passo de espera: até quando. */
  waitUntil?: string | null;
}

export interface Run_Detail {
  id: string;
  workflowId: string;
  status: Run_Status;
  trigger: string;
  triggerData: Record<string, unknown> | null;
  triggeredBy: Workflow_User | null;
  graph: { nodes: Workflow_Node[]; edges: Workflow_Edge[] };
  pending: string[];
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  steps: Run_Step[];
  can: { retry: boolean; rerun: boolean; resume: boolean; cancel: boolean };
}

export interface Workflow_Version {
  id: string;
  createdAt: string;
  createdBy: Workflow_User | null;
  nodes: Workflow_Node[];
  edges: Workflow_Edge[];
  settings: Workflow_Settings;
}

export const isActiveRun = (status: Run_Status) => status === 'queued' || status === 'running' || status === 'waiting';

/** Um passo de uma simulação (`POST …/:workflowId/simulate`): as escritas não acontecem (`simulated`). */
export interface Simulation_Step {
  nodeId: string;
  status: Step_Status;
  port: string | null;
  output: unknown;
  error: string | null;
  simulated: boolean;
}

export interface Simulation_Result {
  steps: Simulation_Step[];
  warnings: (Graph_Warning | string)[];
}

/** O «Testar passo»: só esse passo, com o que os de trás deram. */
export interface Node_Test_Result {
  nodeId: string;
  status: 'succeeded' | 'failed';
  port: string | null;
  input: Record<string, unknown>;
  output: unknown;
  error: string | null;
  simulated: boolean;
}

/** O ficheiro de um workflow exportado (e o que se importa). */
export interface Workflow_Transfer {
  name: string;
  graph: { nodes: Workflow_Node[]; edges: Workflow_Edge[] };
  settings?: Partial<Workflow_Settings>;
}
