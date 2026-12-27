import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CompanyProject,
  CompanyProjectMember,
  Prisma,
  ProjectCycle,
  ProjectModule,
  ProjectState,
} from 'src/generated/prisma/client/client';
import {
  CompanyProjectRepository,
  PinnedProjectRow,
  ProjectDetailRow,
  ProjectListRow,
  ProjectUser,
} from '../company-project-repository';
import { CLOSED_GROUPS } from '../../helpers/projectConstants';

const userSelect = { id: true, fullName: true, email: true } as const;
const openTasks: { where: Prisma.ProjectTaskWhereInput } = {
  where: { state: { group: { notIn: [...CLOSED_GROUPS] } } },
};

@Injectable()
export class PrismaCompanyProjectRepository implements CompanyProjectRepository {
  constructor(private readonly prisma: PrismaService) {}

  // O dono e quem tem `projects.manage` veem todos (`all`); os outros só os projetos de que são membros
  async findProjects(
    companyId: string,
    userId: string,
    all: boolean,
  ): Promise<ProjectListRow[]> {
    return this.prisma.companyProject.findMany({
      where: { companyId, ...(all ? {} : { members: { some: { userId } } }) },
      orderBy: [
        { archivedAt: { sort: 'asc', nulls: 'first' } },
        { name: 'asc' },
      ],
      include: {
        software: { select: { id: true, name: true } },
        members: { where: { userId }, select: { userId: true, role: true } },
        pins: { where: { userId }, select: { id: true } },
        _count: { select: { tasks: openTasks } },
      },
    });
  }

  async findProject(
    id: string,
    userId: string,
  ): Promise<ProjectDetailRow | null> {
    return this.prisma.companyProject.findUnique({
      where: { id },
      include: {
        software: { select: { id: true, name: true } },
        states: { orderBy: { position: 'asc' } },
        modules: { orderBy: [{ position: 'asc' }, { name: 'asc' }] },
        cycles: { orderBy: { startDate: 'asc' } },
        members: {
          include: { user: { select: userSelect } },
          orderBy: { createdAt: 'asc' },
        },
        pins: { where: { userId }, select: { id: true } },
      },
    });
  }

  async findProjectBasic(id: string): Promise<CompanyProject | null> {
    return this.prisma.companyProject.findUnique({ where: { id } });
  }

  async findProjectByIdentifier(
    companyId: string,
    identifier: string,
  ): Promise<CompanyProject | null> {
    return this.prisma.companyProject.findUnique({
      where: { companyId_identifier: { companyId, identifier } },
    });
  }

  async findMembership(
    projectId: string,
    userId: string,
  ): Promise<CompanyProjectMember | null> {
    return this.prisma.companyProjectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
  }

  // O projeto, quem o criou como admin e as colunas; a primeira é a de entrada
  async createProject(
    data: Omit<Prisma.CompanyProjectUncheckedCreateInput, 'settings'>,
    states: { name: string; group: string; color: number }[],
  ): Promise<CompanyProject> {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.companyProject.create({ data });
      await tx.companyProjectMember.create({
        data: {
          projectId: project.id,
          userId: data.createdById,
          role: 'admin',
        },
      });
      let first: string | null = null;
      for (const [position, state] of states.entries()) {
        const created = await tx.projectState.create({
          data: { ...state, position, projectId: project.id },
        });
        first ??= created.id;
      }
      return tx.companyProject.update({
        where: { id: project.id },
        data: { settings: { defaultStateId: first, labels: [] } },
      });
    });
  }

  async updateProject(
    id: string,
    data: Prisma.CompanyProjectUncheckedUpdateInput,
  ): Promise<CompanyProject> {
    return this.prisma.companyProject.update({ where: { id }, data });
  }

  // As tarefas primeiro (a coluna delas não as apaga); o resto vai em cascata
  async deleteProject(id: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.projectTask.deleteMany({ where: { projectId: id } }),
      this.prisma.companyProject.delete({ where: { id } }),
    ]);
  }

  async findSoftware(
    companyId: string,
    id: string,
  ): Promise<{ id: string } | null> {
    return this.prisma.companySoftware.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
  }

  async findSoftwareOptions(
    companyId: string,
  ): Promise<{ id: string; name: string }[]> {
    return this.prisma.companySoftware.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  // Quem pode entrar num projeto: os membros ativos com conta e o dono
  async findCompanyUsers(
    companyId: string,
    ownerId: string,
  ): Promise<ProjectUser[]> {
    return this.prisma.user.findMany({
      where: {
        OR: [
          { id: ownerId },
          { companyMemberships: { some: { companyId, status: 'active' } } },
        ],
      },
      select: userSelect,
      orderBy: { fullName: 'asc' },
    });
  }

  async findUser(id: string): Promise<ProjectUser | null> {
    return this.prisma.user.findUnique({ where: { id }, select: userSelect });
  }

  async findMemberById(id: string): Promise<CompanyProjectMember | null> {
    return this.prisma.companyProjectMember.findUnique({ where: { id } });
  }

  async addMember(
    projectId: string,
    userId: string,
    role: string,
  ): Promise<CompanyProjectMember> {
    return this.prisma.companyProjectMember.create({
      data: { projectId, userId, role },
    });
  }

  async updateMemberRole(
    id: string,
    role: string,
  ): Promise<CompanyProjectMember> {
    return this.prisma.companyProjectMember.update({
      where: { id },
      data: { role },
    });
  }

  async removeMember(id: string, byUserId: string | null): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const member = await tx.companyProjectMember.delete({
        where: { id },
        include: { user: { select: { fullName: true } } },
      });
      const tasks = await tx.projectTask.findMany({
        where: { projectId: member.projectId, assigneeId: member.userId },
        select: { id: true },
      });
      if (!tasks.length) return 0;
      await tx.projectTask.updateMany({
        where: { id: { in: tasks.map((task) => task.id) } },
        data: { assigneeId: null },
      });
      await tx.projectTaskActivity.createMany({
        data: tasks.map((task) => ({
          taskId: task.id,
          userId: byUserId,
          actor: 'user',
          kind: 'assignee',
          data: { from: member.user.fullName, to: null },
        })),
      });
      return tasks.length;
    });
  }

  async countAdmins(projectId: string): Promise<number> {
    return this.prisma.companyProjectMember.count({
      where: { projectId, role: 'admin' },
    });
  }

  async findState(id: string): Promise<ProjectState | null> {
    return this.prisma.projectState.findUnique({ where: { id } });
  }

  async createState(
    data: Prisma.ProjectStateUncheckedCreateInput,
  ): Promise<ProjectState> {
    return this.prisma.projectState.create({ data });
  }

  async updateState(
    id: string,
    data: Prisma.ProjectStateUncheckedUpdateInput,
  ): Promise<ProjectState> {
    return this.prisma.projectState.update({ where: { id }, data });
  }

  // As tarefas da coluna passam para `moveTo` antes de ela sair
  // A data em que fecharam acompanha (abrir tira-a; fechar põe-na nas que não a tinham)
  async deleteState(
    id: string,
    moveTo: { id: string; closed: boolean } | null,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (moveTo && moveTo.closed) {
        await tx.projectTask.updateMany({
          where: { stateId: id, completedAt: null },
          data: { completedAt: new Date() },
        });
      }
      if (moveTo) {
        await tx.projectTask.updateMany({
          where: { stateId: id },
          data: {
            stateId: moveTo.id,
            ...(moveTo.closed ? {} : { completedAt: null }),
          },
        });
      }
      await tx.projectState.delete({ where: { id } });
    });
  }

  async countStates(projectId: string): Promise<number> {
    return this.prisma.projectState.count({ where: { projectId } });
  }

  async countTasksInState(stateId: string): Promise<number> {
    return this.prisma.projectTask.count({ where: { stateId } });
  }

  async maxStatePosition(projectId: string): Promise<number> {
    const result = await this.prisma.projectState.aggregate({
      where: { projectId },
      _max: { position: true },
    });
    return result._max.position ?? -1;
  }

  async setStateOrder(ids: string[]): Promise<void> {
    await this.prisma.$transaction(
      ids.map((id, position) =>
        this.prisma.projectState.update({ where: { id }, data: { position } }),
      ),
    );
  }

  async findModule(id: string): Promise<ProjectModule | null> {
    return this.prisma.projectModule.findUnique({ where: { id } });
  }

  async createModule(
    data: Prisma.ProjectModuleUncheckedCreateInput,
  ): Promise<ProjectModule> {
    return this.prisma.projectModule.create({ data });
  }

  async updateModule(
    id: string,
    data: Prisma.ProjectModuleUncheckedUpdateInput,
  ): Promise<ProjectModule> {
    return this.prisma.projectModule.update({ where: { id }, data });
  }

  async deleteModule(id: string): Promise<void> {
    await this.prisma.projectModule.delete({ where: { id } });
  }

  async findCycle(id: string): Promise<ProjectCycle | null> {
    return this.prisma.projectCycle.findUnique({ where: { id } });
  }

  async createCycle(
    data: Prisma.ProjectCycleUncheckedCreateInput,
  ): Promise<ProjectCycle> {
    return this.prisma.projectCycle.create({ data });
  }

  async updateCycle(
    id: string,
    data: Prisma.ProjectCycleUncheckedUpdateInput,
  ): Promise<ProjectCycle> {
    return this.prisma.projectCycle.update({ where: { id }, data });
  }

  async deleteCycle(id: string): Promise<void> {
    await this.prisma.projectCycle.delete({ where: { id } });
  }

  // Fixar outra vez não faz nada; o novo vai para o fim
  async pin(projectId: string, userId: string): Promise<void> {
    const last = await this.prisma.companyProjectPin.aggregate({
      where: { userId },
      _max: { position: true },
    });
    await this.prisma.companyProjectPin.upsert({
      where: { projectId_userId: { projectId, userId } },
      create: { projectId, userId, position: (last._max.position ?? -1) + 1 },
      update: {},
    });
  }

  async unpin(projectId: string, userId: string): Promise<void> {
    await this.prisma.companyProjectPin.deleteMany({
      where: { projectId, userId },
    });
  }

  async findPins(userId: string): Promise<PinnedProjectRow[]> {
    return this.prisma.companyProjectPin.findMany({
      where: { userId },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        position: true,
        project: {
          include: {
            company: {
              select: {
                id: true,
                name: true,
                slug: true,
                status: true,
                createdById: true,
                members: {
                  where: { userId },
                  select: {
                    status: true,
                    extraPermissions: true,
                    deniedPermissions: true,
                    role: { select: { permissions: true } },
                  },
                },
              },
            },
            members: { where: { userId }, select: { role: true } },
            _count: { select: { tasks: openTasks } },
          },
        },
      },
    });
  }

  // As empresas (destas) com o módulo ligado, na empresa e no catálogo
  async findCompaniesWithModule(
    companyIds: string[],
    moduleName: string,
  ): Promise<Set<string>> {
    if (!companyIds.length) return new Set();
    const rows = await this.prisma.companyModule.findMany({
      where: {
        companyId: { in: companyIds },
        isActive: true,
        module: { name: moduleName, isActive: true },
      },
      select: { companyId: true },
    });
    return new Set(rows.map((row) => row.companyId));
  }
}
