// Os projetos de uma empresa (módulo `projects`), como o backend os devolve

export const PROJECT_ROLES = ["admin", "member", "viewer"] as const;
export type Project_Role = (typeof PROJECT_ROLES)[number];

export const STATE_GROUPS = [
  "backlog",
  "unstarted",
  "started",
  "waiting",
  "completed",
  "cancelled",
] as const;
export type State_Group = (typeof STATE_GROUPS)[number];
export const CLOSED_GROUPS: readonly string[] = ["completed", "cancelled"];

export const TASK_PRIORITIES = [
  "urgent",
  "high",
  "medium",
  "low",
  "none",
] as const;
export type Task_Priority = (typeof TASK_PRIORITIES)[number];

export const RELATION_KINDS = ["blocks", "relates", "duplicates"] as const;
export type Relation_Kind = (typeof RELATION_KINDS)[number];

// Quantas cores há nos tokens `project-color-N` e `project-state-N`
export const PROJECT_COLORS = 8;
export const STATE_COLORS = 8;

export interface Project_User {
  id: string;
  fullName: string;
  email: string;
}

export interface Project_Summary {
  id: string;
  name: string;
  identifier: string;
  description: string;
  color: number;
  archivedAt: string | null;
  createdAt: string;
  software: { id: string; name: string } | null;
  openTasks: number;
  role: Project_Role | null;
  roleSource: Project_Role_Source | null;
  pinned: boolean;
}

// De onde vem o papel: o dono da empresa, o «Gerir» dos projetos no cargo (admin em todos) ou a lista
export type Project_Role_Source = "owner" | "manager" | "member";

export interface Project_State {
  id: string;
  name: string;
  group: State_Group;
  color: number;
  position: number;
  phase: string | null;
}

export interface Project_Module {
  id: string;
  name: string;
  description: string;
  position: number;
}

export interface Project_Cycle {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface Project_Member {
  id: string;
  userId: string;
  role: Project_Role;
  user: Project_User;
}

export interface Project_Label {
  name: string;
  color: number;
}

export interface Project_Detail {
  id: string;
  companyId: string;
  name: string;
  identifier: string;
  description: string;
  color: number;
  archivedAt: string | null;
  createdAt: string;
  software: { id: string; name: string } | null;
  settings: { defaultStateId: string | null; labels: Project_Label[] };
  role: Project_Role;
  roleSource: Project_Role_Source;
  ownerId: string;
  // Quem pode ser responsável: os membros e o dono da empresa
  people: Project_User[];
  pinned: boolean;
  states: Project_State[];
  modules: Project_Module[];
  cycles: Project_Cycle[];
  members: Project_Member[];
}

export interface Project_Task {
  id: string;
  projectId: string;
  key: string;
  number: number;
  title: string;
  state: Pick<Project_State, "id" | "name" | "group" | "color">;
  priority: Task_Priority;
  assignee: Project_User | null;
  labels: string[];
  startDate: string | null;
  dueDate: string | null;
  parentId: string | null;
  cycleId: string | null;
  position: number;
  modules: { id: string; name: string }[];
  source: "user" | "workflow" | "github";
  externalId: string | null;
  externalUrl: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  counts: { children: number; comments: number; links: number };
}

export interface Task_Related {
  id: string;
  projectId: string;
  key: string;
  title: string;
  state: Project_Task["state"];
}

export interface Task_Comment {
  id: string;
  body: string;
  author: "user" | "workflow" | "github";
  user: Project_User | null;
  createdAt: string;
  updatedAt: string;
}

export interface Task_Activity {
  id: string;
  actor: "user" | "workflow" | "github";
  kind: string;
  data: Record<string, unknown>;
  createdAt: string;
  user: Project_User | null;
}

export interface Project_Task_Detail extends Project_Task {
  description: string;
  role: Project_Role;
  createdBy: Project_User | null;
  cycle: { id: string; name: string } | null;
  parent: { id: string; key: string; title: string } | null;
  children: Task_Related[];
  comments: Task_Comment[];
  links: { id: string; title: string; url: string; createdAt: string }[];
  relations: {
    id: string;
    kind: Relation_Kind;
    direction: "from" | "to";
    task: Task_Related;
  }[];
  activity: Task_Activity[];
}

export interface Task_Filters {
  stateId?: string;
  assigneeId?: string;
  priority?: string;
  label?: string;
  moduleId?: string;
  cycleId?: string;
  search?: string;
}

// O que se manda ao criar ou mudar uma tarefa
export interface Task_Input {
  title?: string;
  description?: string;
  stateId?: string;
  priority?: Task_Priority;
  assigneeId?: string | null;
  labels?: string[];
  startDate?: string | null;
  dueDate?: string | null;
  parentId?: string | null;
  cycleId?: string | null;
  moduleIds?: string[];
  beforeId?: string | null;
  afterId?: string | null;
  position?: number;
}

export interface Pinned_Project {
  id: string;
  name: string;
  identifier: string;
  color: number;
  archivedAt: string | null;
  openTasks: number;
  company: { id: string; name: string; slug: string };
}

export const roleCan = (
  role: Project_Role | null | undefined,
  need: "view" | "edit" | "admin",
) => {
  const rank = { viewer: 0, member: 1, admin: 2 } as const;
  const needed = { view: 0, edit: 1, admin: 2 } as const;
  return !!role && rank[role] >= needed[need];
};
