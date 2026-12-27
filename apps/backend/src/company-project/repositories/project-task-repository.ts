import {
  Prisma,
  ProjectState,
  ProjectTask,
  ProjectTaskComment,
  ProjectTaskLink,
  ProjectTaskRelation,
} from 'src/generated/prisma/client/client';
import { ProjectUser } from './company-project-repository';

/** Uma tarefa na lista ou no quadro. */
export type TaskListRow = ProjectTask & {
  state: Pick<ProjectState, 'id' | 'name' | 'group' | 'color'>;
  assignee: ProjectUser | null;
  modules: { module: { id: string; name: string } }[];
  _count: { children: number; comments: number; links: number };
};

type RelatedRow = ProjectTask & {
  state: Pick<ProjectState, 'id' | 'name' | 'group' | 'color'>;
  project: { id: string; identifier: string };
};

/** Uma tarefa aberta: o que a lista tem e os comentários, links, relações e histórico. */
export type TaskDetailRow = TaskListRow & {
  createdBy: ProjectUser | null;
  cycle: { id: string; name: string } | null;
  parent: { id: string; number: number; title: string } | null;
  children: (ProjectTask & {
    state: Pick<ProjectState, 'id' | 'name' | 'group' | 'color'>;
  })[];
  comments: (ProjectTaskComment & { user: ProjectUser | null })[];
  links: ProjectTaskLink[];
  activity: {
    id: string;
    userId: string | null;
    actor: string;
    kind: string;
    data: Prisma.JsonValue;
    createdAt: Date;
  }[];
  relations: (ProjectTaskRelation & { to: RelatedRow })[];
  relatedTo: (ProjectTaskRelation & { from: RelatedRow })[];
};

export type TaskWithState = ProjectTask & {
  state: ProjectState;
  modules: { module: { id: string; name: string } }[];
  assignee: ProjectUser | null;
  cycle: { id: string; name: string } | null;
};

export interface ActivityEntry {
  userId: string | null;
  actor: string;
  kind: string;
  data?: Prisma.InputJsonValue;
}

export interface ProjectTaskRepository {
  findTasks(
    where: Prisma.ProjectTaskWhereInput,
    take: number,
  ): Promise<TaskListRow[]>;
  findTaskRow(id: string): Promise<TaskListRow | null>;
  findTaskDetail(id: string): Promise<TaskDetailRow | null>;
  findTask(id: string): Promise<TaskWithState | null>;
  findTaskByExternalId(
    projectId: string,
    externalId: string,
  ): Promise<TaskWithState | null>;
  findTaskByNumber(
    projectId: string,
    number: number,
  ): Promise<ProjectTask | null>;
  columnSlots(stateId: string): Promise<{ id: string; position: number }[]>;
  maxPosition(stateId: string): Promise<number>;
  createTask(
    projectId: string,
    data: Omit<
      Prisma.ProjectTaskUncheckedCreateInput,
      'projectId' | 'number' | 'position'
    >,
    moduleIds: string[],
    activity: ActivityEntry,
  ): Promise<ProjectTask>;
  updateTask(
    id: string,
    data: Prisma.ProjectTaskUncheckedUpdateInput,
    moduleIds: string[] | null,
    activity: ActivityEntry[],
  ): Promise<void>;
  renumber(order: string[]): Promise<void>;
  deleteTask(id: string): Promise<void>;
  addActivity(taskId: string, entries: ActivityEntry[]): Promise<void>;
  findUsers(ids: string[]): Promise<ProjectUser[]>;
  createComment(
    data: Prisma.ProjectTaskCommentUncheckedCreateInput,
    activity: ActivityEntry,
  ): Promise<ProjectTaskComment & { user: ProjectUser | null }>;
  findComment(id: string): Promise<ProjectTaskComment | null>;
  updateComment(
    id: string,
    body: string,
  ): Promise<ProjectTaskComment & { user: ProjectUser | null }>;
  deleteComment(id: string): Promise<void>;
  createLink(
    data: Prisma.ProjectTaskLinkUncheckedCreateInput,
    activity: ActivityEntry,
  ): Promise<ProjectTaskLink>;
  findLink(id: string): Promise<ProjectTaskLink | null>;
  deleteLink(id: string, activity: ActivityEntry): Promise<void>;
  createRelation(
    taskId: string,
    data: Prisma.ProjectTaskRelationUncheckedCreateInput,
    activity: ActivityEntry,
  ): Promise<ProjectTaskRelation>;
  findRelation(id: string): Promise<ProjectTaskRelation | null>;
  deleteRelation(
    id: string,
    taskId: string,
    activity: ActivityEntry,
  ): Promise<void>;
  findProjectsByIds(
    ids: string[],
  ): Promise<{ id: string; identifier: string }[]>;
}
