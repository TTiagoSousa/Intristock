import {
  CompanyProject,
  CompanyProjectMember,
  Prisma,
  ProjectCycle,
  ProjectModule,
  ProjectState,
} from 'src/generated/prisma/client/client';

export interface ProjectUser {
  id: string;
  fullName: string;
  email: string;
}

/** Um projeto na lista da empresa: as contagens e o papel de quem pede. */
export type ProjectListRow = CompanyProject & {
  software: { id: string; name: string } | null;
  members: { userId: string; role: string }[];
  pins: { id: string }[];
  _count: { tasks: number };
};

/** Um projeto aberto: as colunas, os módulos, os ciclos e os membros. */
export type ProjectDetailRow = CompanyProject & {
  software: { id: string; name: string } | null;
  states: ProjectState[];
  modules: ProjectModule[];
  cycles: ProjectCycle[];
  members: (CompanyProjectMember & { user: ProjectUser })[];
  pins: { id: string }[];
};

export type PinnedProjectRow = {
  id: string;
  position: number;
  project: CompanyProject & {
    company: {
      id: string;
      name: string;
      slug: string;
      status: string;
      createdById: string;
      members: {
        status: string;
        role: { permissions: string[] } | null;
        extraPermissions: string[];
        deniedPermissions: string[];
      }[];
    };
    members: { role: string }[];
    _count: { tasks: number };
  };
};

export interface CompanyProjectRepository {
  findProjects(
    companyId: string,
    userId: string,
    all: boolean,
  ): Promise<ProjectListRow[]>;
  findProject(id: string, userId: string): Promise<ProjectDetailRow | null>;
  findProjectBasic(id: string): Promise<CompanyProject | null>;
  findProjectByIdentifier(
    companyId: string,
    identifier: string,
  ): Promise<CompanyProject | null>;
  findMembership(
    projectId: string,
    userId: string,
  ): Promise<CompanyProjectMember | null>;
  createProject(
    data: Omit<Prisma.CompanyProjectUncheckedCreateInput, 'settings'>,
    states: { name: string; group: string; color: number }[],
  ): Promise<CompanyProject>;
  updateProject(
    id: string,
    data: Prisma.CompanyProjectUncheckedUpdateInput,
  ): Promise<CompanyProject>;
  deleteProject(id: string): Promise<void>;
  findSoftware(companyId: string, id: string): Promise<{ id: string } | null>;
  findSoftwareOptions(
    companyId: string,
  ): Promise<{ id: string; name: string }[]>;
  findCompanyUsers(companyId: string, ownerId: string): Promise<ProjectUser[]>;
  findUser(id: string): Promise<ProjectUser | null>;
  findMemberById(id: string): Promise<CompanyProjectMember | null>;
  addMember(
    projectId: string,
    userId: string,
    role: string,
  ): Promise<CompanyProjectMember>;
  updateMemberRole(id: string, role: string): Promise<CompanyProjectMember>;
  // Tira-o da lista e das tarefas de que era responsável (com o histórico), numa transação;
  // devolve quantas tarefas ficaram sem responsável
  removeMember(id: string, byUserId: string | null): Promise<number>;
  countAdmins(projectId: string): Promise<number>;
  findState(id: string): Promise<ProjectState | null>;
  createState(
    data: Prisma.ProjectStateUncheckedCreateInput,
  ): Promise<ProjectState>;
  updateState(
    id: string,
    data: Prisma.ProjectStateUncheckedUpdateInput,
  ): Promise<ProjectState>;
  deleteState(
    id: string,
    moveTo: { id: string; closed: boolean } | null,
  ): Promise<void>;
  countStates(projectId: string): Promise<number>;
  countTasksInState(stateId: string): Promise<number>;
  maxStatePosition(projectId: string): Promise<number>;
  setStateOrder(ids: string[]): Promise<void>;
  findModule(id: string): Promise<ProjectModule | null>;
  createModule(
    data: Prisma.ProjectModuleUncheckedCreateInput,
  ): Promise<ProjectModule>;
  updateModule(
    id: string,
    data: Prisma.ProjectModuleUncheckedUpdateInput,
  ): Promise<ProjectModule>;
  deleteModule(id: string): Promise<void>;
  findCycle(id: string): Promise<ProjectCycle | null>;
  createCycle(
    data: Prisma.ProjectCycleUncheckedCreateInput,
  ): Promise<ProjectCycle>;
  updateCycle(
    id: string,
    data: Prisma.ProjectCycleUncheckedUpdateInput,
  ): Promise<ProjectCycle>;
  deleteCycle(id: string): Promise<void>;
  pin(projectId: string, userId: string): Promise<void>;
  unpin(projectId: string, userId: string): Promise<void>;
  findPins(userId: string): Promise<PinnedProjectRow[]>;
  findCompaniesWithModule(
    companyIds: string[],
    moduleName: string,
  ): Promise<Set<string>>;
}
