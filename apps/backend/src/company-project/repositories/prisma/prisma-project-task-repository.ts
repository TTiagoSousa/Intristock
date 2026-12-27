import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  Prisma,
  ProjectTask,
  ProjectTaskComment,
  ProjectTaskLink,
  ProjectTaskRelation,
} from 'src/generated/prisma/client/client';
import {
  ActivityEntry,
  ProjectTaskRepository,
  TaskDetailRow,
  TaskListRow,
  TaskWithState,
} from '../project-task-repository';
import { ProjectUser } from '../company-project-repository';

const userSelect = { id: true, fullName: true, email: true } as const;
const stateSelect = { id: true, name: true, group: true, color: true } as const;

const listInclude = {
  state: { select: stateSelect },
  assignee: { select: userSelect },
  modules: { select: { module: { select: { id: true, name: true } } } },
  _count: { select: { children: true, comments: true, links: true } },
} as const;

const relatedInclude = {
  state: { select: stateSelect },
  project: { select: { id: true, identifier: true } },
} as const;

const fullInclude = {
  state: true,
  assignee: { select: userSelect },
  modules: { select: { module: { select: { id: true, name: true } } } },
  cycle: { select: { id: true, name: true } },
} as const;

const activityRow = (taskId: string, entry: ActivityEntry) => ({
  taskId,
  userId: entry.userId,
  actor: entry.actor,
  kind: entry.kind,
  data: entry.data ?? {},
});

@Injectable()
export class PrismaProjectTaskRepository implements ProjectTaskRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findTasks(
    where: Prisma.ProjectTaskWhereInput,
    take: number,
  ): Promise<TaskListRow[]> {
    return this.prisma.projectTask.findMany({
      where,
      include: listInclude,
      orderBy: [{ position: 'asc' }, { number: 'desc' }],
      take,
    });
  }

  async findTaskRow(id: string): Promise<TaskListRow | null> {
    return this.prisma.projectTask.findUnique({
      where: { id },
      include: listInclude,
    });
  }

  async findTaskDetail(id: string): Promise<TaskDetailRow | null> {
    return this.prisma.projectTask.findUnique({
      where: { id },
      include: {
        ...listInclude,
        createdBy: { select: userSelect },
        cycle: { select: { id: true, name: true } },
        parent: { select: { id: true, number: true, title: true } },
        children: {
          include: { state: { select: stateSelect } },
          orderBy: { number: 'asc' },
        },
        comments: {
          include: { user: { select: userSelect } },
          orderBy: { createdAt: 'asc' },
        },
        links: { orderBy: { createdAt: 'asc' } },
        activity: { orderBy: { createdAt: 'desc' }, take: 200 },
        relations: { include: { to: { include: relatedInclude } } },
        relatedTo: { include: { from: { include: relatedInclude } } },
      },
    });
  }

  async findTask(id: string): Promise<TaskWithState | null> {
    return this.prisma.projectTask.findUnique({
      where: { id },
      include: fullInclude,
    });
  }

  async findTaskByExternalId(
    projectId: string,
    externalId: string,
  ): Promise<TaskWithState | null> {
    return this.prisma.projectTask.findUnique({
      where: { projectId_externalId: { projectId, externalId } },
      include: fullInclude,
    });
  }

  async findTaskByNumber(
    projectId: string,
    number: number,
  ): Promise<ProjectTask | null> {
    return this.prisma.projectTask.findUnique({
      where: { projectId_number: { projectId, number } },
    });
  }

  async columnSlots(
    stateId: string,
  ): Promise<{ id: string; position: number }[]> {
    return this.prisma.projectTask.findMany({
      where: { stateId },
      select: { id: true, position: true },
      orderBy: [{ position: 'asc' }, { number: 'desc' }],
    });
  }

  async maxPosition(stateId: string): Promise<number> {
    const result = await this.prisma.projectTask.aggregate({
      where: { stateId },
      _max: { position: true },
    });
    return result._max.position ?? 0;
  }

  // O número sai do contador do projeto e a posição (o fim da coluna) do máximo dela, os
  // dois na mesma transação e depois de prender a linha do projeto: dois pedidos ao mesmo
  // tempo não ficam com o mesmo número nem com a mesma posição
  async createTask(
    projectId: string,
    data: Omit<
      Prisma.ProjectTaskUncheckedCreateInput,
      'projectId' | 'number' | 'position'
    >,
    moduleIds: string[],
    activity: ActivityEntry,
  ): Promise<ProjectTask> {
    return this.prisma.$transaction(async (tx) => {
      const counter = await tx.companyProject.update({
        where: { id: projectId },
        data: { nextNumber: { increment: 1 } },
        select: { nextNumber: true },
      });
      const last = await tx.projectTask.aggregate({
        where: { stateId: data.stateId },
        _max: { position: true },
      });
      const task = await tx.projectTask.create({
        data: {
          ...data,
          projectId,
          number: counter.nextNumber - 1,
          position: (last._max.position ?? 0) + 1,
        },
      });
      if (moduleIds.length) {
        await tx.projectTaskModule.createMany({
          data: moduleIds.map((moduleId) => ({ taskId: task.id, moduleId })),
        });
      }
      await tx.projectTaskActivity.create({
        data: activityRow(task.id, activity),
      });
      return task;
    });
  }

  async updateTask(
    id: string,
    data: Prisma.ProjectTaskUncheckedUpdateInput,
    moduleIds: string[] | null,
    activity: ActivityEntry[],
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (moduleIds) {
        await tx.projectTaskModule.deleteMany({ where: { taskId: id } });
        if (moduleIds.length) {
          await tx.projectTaskModule.createMany({
            data: moduleIds.map((moduleId) => ({ taskId: id, moduleId })),
          });
        }
      }
      await tx.projectTask.update({ where: { id }, data });
      if (activity.length) {
        await tx.projectTaskActivity.createMany({
          data: activity.map((entry) => activityRow(id, entry)),
        });
      }
    });
  }

  async renumber(order: string[]): Promise<void> {
    await this.prisma.$transaction(
      order.map((id, index) =>
        this.prisma.projectTask.update({
          where: { id },
          data: { position: index + 1 },
        }),
      ),
    );
  }

  async deleteTask(id: string): Promise<void> {
    await this.prisma.projectTask.delete({ where: { id } });
  }

  async addActivity(taskId: string, entries: ActivityEntry[]): Promise<void> {
    if (!entries.length) return;
    await this.prisma.projectTaskActivity.createMany({
      data: entries.map((entry) => activityRow(taskId, entry)),
    });
  }

  async findUsers(ids: string[]): Promise<ProjectUser[]> {
    if (!ids.length) return [];
    return this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: userSelect,
    });
  }

  async createComment(
    data: Prisma.ProjectTaskCommentUncheckedCreateInput,
    activity: ActivityEntry,
  ): Promise<ProjectTaskComment & { user: ProjectUser | null }> {
    return this.prisma.$transaction(async (tx) => {
      const comment = await tx.projectTaskComment.create({
        data,
        include: { user: { select: userSelect } },
      });
      await tx.projectTaskActivity.create({
        data: activityRow(data.taskId, {
          ...activity,
          data: { commentId: comment.id },
        }),
      });
      return comment;
    });
  }

  async findComment(id: string): Promise<ProjectTaskComment | null> {
    return this.prisma.projectTaskComment.findUnique({ where: { id } });
  }

  async updateComment(
    id: string,
    body: string,
  ): Promise<ProjectTaskComment & { user: ProjectUser | null }> {
    return this.prisma.projectTaskComment.update({
      where: { id },
      data: { body },
      include: { user: { select: userSelect } },
    });
  }

  async deleteComment(id: string): Promise<void> {
    await this.prisma.projectTaskComment.delete({ where: { id } });
  }

  async createLink(
    data: Prisma.ProjectTaskLinkUncheckedCreateInput,
    activity: ActivityEntry,
  ): Promise<ProjectTaskLink> {
    const [link] = await this.prisma.$transaction([
      this.prisma.projectTaskLink.create({ data }),
      this.prisma.projectTaskActivity.create({
        data: activityRow(data.taskId, activity),
      }),
    ]);
    return link;
  }

  async findLink(id: string): Promise<ProjectTaskLink | null> {
    return this.prisma.projectTaskLink.findUnique({ where: { id } });
  }

  async deleteLink(id: string, activity: ActivityEntry): Promise<void> {
    const link = await this.prisma.projectTaskLink.findUniqueOrThrow({
      where: { id },
    });
    await this.prisma.$transaction([
      this.prisma.projectTaskLink.delete({ where: { id } }),
      this.prisma.projectTaskActivity.create({
        data: activityRow(link.taskId, activity),
      }),
    ]);
  }

  async createRelation(
    taskId: string,
    data: Prisma.ProjectTaskRelationUncheckedCreateInput,
    activity: ActivityEntry,
  ): Promise<ProjectTaskRelation> {
    const [relation] = await this.prisma.$transaction([
      this.prisma.projectTaskRelation.create({ data }),
      this.prisma.projectTaskActivity.create({
        data: activityRow(taskId, activity),
      }),
    ]);
    return relation;
  }

  async findRelation(id: string): Promise<ProjectTaskRelation | null> {
    return this.prisma.projectTaskRelation.findUnique({ where: { id } });
  }

  async deleteRelation(
    id: string,
    taskId: string,
    activity: ActivityEntry,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.projectTaskRelation.delete({ where: { id } }),
      this.prisma.projectTaskActivity.create({
        data: activityRow(taskId, activity),
      }),
    ]);
  }

  async findProjectsByIds(
    ids: string[],
  ): Promise<{ id: string; identifier: string }[]> {
    return this.prisma.companyProject.findMany({
      where: { id: { in: ids } },
      select: { id: true, identifier: true },
    });
  }
}
