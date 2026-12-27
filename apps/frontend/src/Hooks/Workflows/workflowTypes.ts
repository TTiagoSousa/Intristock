// Os workflows de uma empresa (módulo `workflows`), como o backend os devolve

export type Workflow_Role = 'owner' | 'editor' | 'runner' | 'viewer';
export const WORKFLOW_ROLES: Workflow_Role[] = ['owner', 'editor', 'runner', 'viewer'];

export type Run_Status = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
export const RUN_STATUSES: Run_Status[] = ['queued', 'running', 'succeeded', 'failed', 'cancelled'];

/** `interrupted`: o servidor reiniciou a meio do passo (corre outra vez quando a execução continua). */
export type Step_Status = 'running' | 'succeeded' | 'failed' | 'skipped' | 'interrupted';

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

export type Config_Field_Kind =
  'text' | 'textarea' | 'select' | 'repository' | 'project' | 'state' | 'labels' | 'priority';

export interface Config_Field {
  key: string;
  kind: Config_Field_Kind;
  required?: boolean;
  options?: string[];
  template?: boolean;
  default?: unknown;
  dependsOn?: string;
  maxLength?: number;
}

export interface Node_Type {
  type: string;
  category: 'trigger' | 'logic' | 'project';
  app: 'core' | 'github' | 'projects';
  ports: string[];
  errorPort: boolean;
  trigger: 'manual' | 'github_issue' | 'github_pr' | null;
  config: Config_Field[];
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
}

export interface Run_Summary {
  id: string;
  workflow: { id: string; name: string };
  status: Run_Status;
  trigger: 'manual' | 'github' | 'retry';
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
}

export interface Run_Detail {
  id: string;
  workflowId: string;
  status: Run_Status;
  trigger: 'manual' | 'github' | 'retry';
  triggerData: Record<string, unknown> | null;
  triggeredBy: Workflow_User | null;
  graph: { nodes: Workflow_Node[]; edges: Workflow_Edge[] };
  pending: string[];
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  steps: Run_Step[];
  can: { retry: boolean; cancel: boolean };
}

export interface Workflow_Version {
  id: string;
  createdAt: string;
  createdBy: Workflow_User | null;
  nodes: Workflow_Node[];
  edges: Workflow_Edge[];
  settings: Workflow_Settings;
}

export const isActiveRun = (status: Run_Status) => status === 'queued' || status === 'running';
