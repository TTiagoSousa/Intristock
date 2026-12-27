import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CompanyWorkflow,
  CompanyWorkflowMember,
  CompanyWorkflowRun,
  CompanyWorkflowRunStep,
  CompanyWorkflowVersion,
  Prisma,
} from 'src/generated/prisma/client/client';
import { MAX_VERSIONS } from '../../workflow.types';
import {
  NewRun,
  QueuedWorkflow,
  WorkflowDetailRow,
  WorkflowFilters,
  WorkflowListRow,
  WorkflowRepository,
  WorkflowUser,
} from '../workflow-repository';

const userSelect = { id: true, fullName: true, email: true } as const;
const lastRun = {
  orderBy: { startedAt: 'desc' },
  take: 1,
  select: { id: true, status: true, startedAt: true, finishedAt: true },
} as const;

@Injectable()
export class PrismaWorkflowRepository implements WorkflowRepository {
  constructor(private readonly prisma: PrismaService) {}

  // --- workflows ---

  // Quem gere vê todos (`userId` nulo); os outros só os workflows de que são membros
  async findWorkflows(
    companyId: string,
    userId: string,
    all: boolean,
    filters: WorkflowFilters,
  ): Promise<WorkflowListRow[]> {
    return this.prisma.companyWorkflow.findMany({
      where: {
        companyId,
        ...(all ? {} : { members: { some: { userId } } }),
        ...(filters.softwareId ? { softwareId: filters.softwareId } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...(filters.enabled !== undefined ? { enabled: filters.enabled } : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        software: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
        members: { where: { userId }, select: { role: true } },
        runs: lastRun,
      },
    });
  }

  async findWorkflowIds(companyId: string, userId: string, all: boolean) {
    const rows = await this.prisma.companyWorkflow.findMany({
      where: { companyId, ...(all ? {} : { members: { some: { userId } } }) },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async findWorkflow(id: string): Promise<CompanyWorkflow | null> {
    return this.prisma.companyWorkflow.findUnique({ where: { id } });
  }

  async findWorkflowDetail(id: string): Promise<WorkflowDetailRow | null> {
    return this.prisma.companyWorkflow.findUnique({
      where: { id },
      include: {
        software: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
        createdBy: { select: userSelect },
        members: {
          orderBy: { createdAt: 'asc' },
          include: { user: { select: userSelect } },
        },
        runs: lastRun,
      },
    });
  }

  async createWorkflow(
    data: Prisma.CompanyWorkflowUncheckedCreateInput,
  ): Promise<CompanyWorkflow> {
    return this.prisma.$transaction(async (tx) => {
      const workflow = await tx.companyWorkflow.create({ data });
      await tx.companyWorkflowMember.create({
        data: {
          workflowId: workflow.id,
          userId: data.createdById,
          role: 'owner',
        },
      });
      await tx.companyWorkflowVersion.create({
        data: {
          workflowId: workflow.id,
          nodes: data.nodes ?? [],
          edges: data.edges ?? [],
          settings: data.settings ?? {},
          createdById: data.createdById,
        },
      });
      return workflow;
    });
  }

  // Guarda e, com `version`, junta uma versão do desenho e deixa só as 30 últimas
  async updateWorkflow(
    id: string,
    data: Prisma.CompanyWorkflowUncheckedUpdateInput,
    version?: {
      nodes: Prisma.InputJsonValue;
      edges: Prisma.InputJsonValue;
      settings: Prisma.InputJsonValue;
      createdById: string;
    },
  ): Promise<CompanyWorkflow> {
    return this.prisma.$transaction(async (tx) => {
      const workflow = await tx.companyWorkflow.update({ where: { id }, data });
      if (version) {
        await tx.companyWorkflowVersion.create({
          data: { workflowId: id, ...version },
        });
        const old = await tx.companyWorkflowVersion.findMany({
          where: { workflowId: id },
          orderBy: { createdAt: 'desc' },
          skip: MAX_VERSIONS,
          select: { id: true },
        });
        if (old.length)
          await tx.companyWorkflowVersion.deleteMany({
            where: { id: { in: old.map((row) => row.id) } },
          });
      }
      return workflow;
    });
  }

  async deleteWorkflow(id: string): Promise<void> {
    await this.prisma.companyWorkflow.delete({ where: { id } });
  }

  // Os ligados com gatilho, das empresas ativas (as voltas do GitHub)
  async findEnabledWorkflows(): Promise<CompanyWorkflow[]> {
    return this.prisma.companyWorkflow.findMany({
      where: { enabled: true, company: { status: 'active' } },
    });
  }

  async findAllSettings() {
    return this.prisma.companyWorkflow.findMany({
      select: { id: true, settings: true },
    });
  }

  // --- membros ---

  async findMembership(
    workflowId: string,
    userId: string,
  ): Promise<CompanyWorkflowMember | null> {
    return this.prisma.companyWorkflowMember.findUnique({
      where: { workflowId_userId: { workflowId, userId } },
    });
  }

  async findMemberById(id: string): Promise<CompanyWorkflowMember | null> {
    return this.prisma.companyWorkflowMember.findUnique({ where: { id } });
  }

  async addMember(workflowId: string, userId: string, role: string) {
    return this.prisma.companyWorkflowMember.create({
      data: { workflowId, userId, role },
      include: { user: { select: userSelect } },
    });
  }

  async updateMember(id: string, role: string) {
    return this.prisma.companyWorkflowMember.update({
      where: { id },
      data: { role },
      include: { user: { select: userSelect } },
    });
  }

  async removeMember(id: string): Promise<void> {
    await this.prisma.companyWorkflowMember.delete({ where: { id } });
  }

  async countOwners(workflowId: string): Promise<number> {
    return this.prisma.companyWorkflowMember.count({
      where: { workflowId, role: 'owner' },
    });
  }

  // As contas que podem entrar: os membros ativos da empresa e o dono
  async findCompanyUsers(
    companyId: string,
    ownerId: string,
  ): Promise<WorkflowUser[]> {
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

  // --- execuções ---

  async createRun(data: NewRun): Promise<CompanyWorkflowRun> {
    return this.prisma.companyWorkflowRun.create({ data });
  }

  /**
   * As execuções de um gatilho e o estado dele na mesma transação, só se o gatilho não
   * recomeçou entretanto (`triggerVersion`): um reinício a meio nunca repete nenhuma.
   */
  async startTriggeredRuns(
    workflowId: string,
    triggerVersion: number,
    runs: NewRun[],
    triggerState: Prisma.InputJsonValue,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const saved = await tx.companyWorkflow.updateMany({
        where: { id: workflowId, triggerVersion, enabled: true },
        data: { triggerState },
      });
      if (!saved.count) return false;
      for (const run of runs) await tx.companyWorkflowRun.create({ data: run });
      return true;
    });
  }

  async findRuns(
    where: Prisma.CompanyWorkflowRunWhereInput,
    skip: number,
    take: number,
  ) {
    const [rows, total] = await Promise.all([
      this.prisma.companyWorkflowRun.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        skip,
        take,
        select: {
          id: true,
          workflowId: true,
          status: true,
          trigger: true,
          error: true,
          startedAt: true,
          finishedAt: true,
          triggerData: true,
          workflow: { select: { id: true, name: true } },
          triggeredBy: { select: userSelect },
          _count: { select: { steps: true } },
        },
      }),
      this.prisma.companyWorkflowRun.count({ where }),
    ]);
    return { rows, total };
  }

  async findRun(id: string) {
    return this.prisma.companyWorkflowRun.findUnique({
      where: { id },
      include: {
        triggeredBy: { select: userSelect },
        steps: { orderBy: { startedAt: 'asc' } },
      },
    });
  }

  async updateRun(
    id: string,
    data: Prisma.CompanyWorkflowRunUncheckedUpdateInput,
  ): Promise<void> {
    await this.prisma.companyWorkflowRun.update({ where: { id }, data });
  }

  // Muda só se ainda estiver no estado esperado (dois a mexer na mesma não se pisam)
  async updateRunIf(
    id: string,
    status: string[],
    data: Prisma.CompanyWorkflowRunUncheckedUpdateInput,
  ): Promise<boolean> {
    const result = await this.prisma.companyWorkflowRun.updateMany({
      where: { id, status: { in: status } },
      data,
    });
    return result.count > 0;
  }

  async findRunStatus(id: string): Promise<string | null> {
    const row = await this.prisma.companyWorkflowRun.findUnique({
      where: { id },
      select: { status: true },
    });
    return row?.status ?? null;
  }

  /**
   * Os workflows com execuções em fila: a empresa, o máximo em paralelo e a mais antiga
   * (para dar a vez por ordem de chegada sem que um workflow cheio tape os outros).
   */
  async findQueuedWorkflows(): Promise<QueuedWorkflow[]> {
    const groups = await this.prisma.companyWorkflowRun.groupBy({
      by: ['workflowId'],
      where: { status: 'queued' },
      _min: { startedAt: true },
    });
    if (!groups.length) return [];
    const workflows = await this.prisma.companyWorkflow.findMany({
      where: { id: { in: groups.map((group) => group.workflowId) } },
      select: { id: true, companyId: true, maxParallel: true },
    });
    const byId = new Map(workflows.map((row) => [row.id, row]));
    return groups.flatMap((group) => {
      const workflow = byId.get(group.workflowId);
      return workflow
        ? [
            {
              workflowId: workflow.id,
              companyId: workflow.companyId,
              maxParallel: workflow.maxParallel,
              oldest: group._min.startedAt ?? new Date(0),
            },
          ]
        : [];
    });
  }

  // As mais antigas em fila de um workflow
  async findQueuedRunIds(workflowId: string, take: number): Promise<string[]> {
    const rows = await this.prisma.companyWorkflowRun.findMany({
      where: { workflowId, status: 'queued' },
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
      take,
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async countQueued(workflowId: string): Promise<number> {
    return this.prisma.companyWorkflowRun.count({
      where: { workflowId, status: 'queued' },
    });
  }

  // Cancela as em fila de um workflow (a empresa desativou-se ou desligou o módulo)
  async cancelQueuedRuns(workflowId: string, error: string): Promise<number> {
    const result = await this.prisma.companyWorkflowRun.updateMany({
      where: { workflowId, status: 'queued' },
      data: { status: 'cancelled', error, finishedAt: new Date() },
    });
    return result.count;
  }

  // A execução que esta repete (`undefined`: esta já não existe)
  async findRetryOf(id: string): Promise<string | null | undefined> {
    const row = await this.prisma.companyWorkflowRun.findUnique({
      where: { id },
      select: { retryOfId: true },
    });
    return row ? row.retryOfId : undefined;
  }

  // A repetição de uma execução, se já houver (só há uma)
  async findRetryRun(retryOfId: string): Promise<{ id: string } | null> {
    return this.prisma.companyWorkflowRun.findUnique({
      where: { retryOfId },
      select: { id: true },
    });
  }

  // Quem guardou a última versão do desenho
  async findLatestVersionAuthor(workflowId: string): Promise<string | null> {
    const row = await this.prisma.companyWorkflowVersion.findFirst({
      where: { workflowId },
      orderBy: { createdAt: 'desc' },
      select: { createdById: true },
    });
    return row?.createdById ?? null;
  }

  async countRunning(workflowIds: string[]): Promise<Map<string, number>> {
    const rows = await this.prisma.companyWorkflowRun.groupBy({
      by: ['workflowId'],
      where: { status: 'running', workflowId: { in: workflowIds } },
      _count: { _all: true },
    });
    return new Map(rows.map((row) => [row.workflowId, row._count._all]));
  }

  async findRunningIds(): Promise<string[]> {
    const rows = await this.prisma.companyWorkflowRun.findMany({
      where: { status: 'running' },
      orderBy: { startedAt: 'asc' },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async deleteFinishedRuns(workflowId: string, before: Date): Promise<number> {
    const result = await this.prisma.companyWorkflowRun.deleteMany({
      where: {
        workflowId,
        status: { in: ['succeeded', 'failed', 'cancelled'] },
        finishedAt: { lt: before },
      },
    });
    return result.count;
  }

  // --- passos ---

  async findSteps(runId: string): Promise<CompanyWorkflowRunStep[]> {
    return this.prisma.companyWorkflowRunStep.findMany({
      where: { runId },
      orderBy: { startedAt: 'asc' },
    });
  }

  async createStep(
    data: Prisma.CompanyWorkflowRunStepUncheckedCreateInput,
  ): Promise<CompanyWorkflowRunStep> {
    return this.prisma.companyWorkflowRunStep.create({ data });
  }

  async updateStep(
    id: string,
    data: Prisma.CompanyWorkflowRunStepUncheckedUpdateInput,
  ): Promise<void> {
    await this.prisma.companyWorkflowRunStep.update({ where: { id }, data });
  }

  // --- versões ---

  async findVersions(workflowId: string) {
    return this.prisma.companyWorkflowVersion.findMany({
      where: { workflowId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        createdById: true,
        nodes: true,
        edges: true,
        settings: true,
      },
    });
  }

  async findVersion(id: string): Promise<CompanyWorkflowVersion | null> {
    return this.prisma.companyWorkflowVersion.findUnique({ where: { id } });
  }

  async findUsers(ids: string[]): Promise<WorkflowUser[]> {
    if (!ids.length) return [];
    return this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: userSelect,
    });
  }

  // --- o que os nós escolhem ---

  // Sem `userId` todos (o dono da empresa); com ele, os projetos de que é membro
  async findProjectOptions(companyId: string, userId: string | null) {
    return this.prisma.companyProject.findMany({
      where: {
        companyId,
        archivedAt: null,
        ...(userId ? { members: { some: { userId } } } : {}),
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        identifier: true,
        softwareId: true,
        states: {
          orderBy: { position: 'asc' },
          select: { id: true, name: true, group: true },
        },
      },
    });
  }

  async findSoftwareOptions(companyId: string) {
    return this.prisma.companySoftware.findMany({
      where: { companyId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  }

  async findRepositoryOptions(companyId: string) {
    return this.prisma.githubRepository.findMany({
      where: { companyId },
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        fullName: true,
        watched: true,
        softwareId: true,
        connection: { select: { paused: true, pollMinutes: true } },
      },
    });
  }

  async findProjectBasic(id: string) {
    return this.prisma.companyProject.findUnique({
      where: { id },
      select: { id: true, companyId: true, archivedAt: true },
    });
  }

  async findStateProject(id: string): Promise<string | null> {
    const row = await this.prisma.projectState.findUnique({
      where: { id },
      select: { projectId: true },
    });
    return row?.projectId ?? null;
  }

  // O id do repositório no GitHub (não muda quando o repositório muda de nome)
  async findRepositoryGithubId(id: string): Promise<number | null> {
    const row = await this.prisma.githubRepository.findUnique({
      where: { id },
      select: { githubId: true },
    });
    return row?.githubId ?? null;
  }

  async findRepository(id: string) {
    return this.prisma.githubRepository.findUnique({
      where: { id },
      select: {
        id: true,
        companyId: true,
        watched: true,
        connection: { select: { paused: true } },
      },
    });
  }

  async findSoftware(id: string) {
    return this.prisma.companySoftware.findUnique({
      where: { id },
      select: { id: true, companyId: true },
    });
  }
}
