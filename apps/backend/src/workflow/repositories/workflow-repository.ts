import {
  CompanyWorkflow,
  CompanyWorkflowMember,
  CompanyWorkflowRun,
  Prisma,
} from 'src/generated/prisma/client/client';

export interface WorkflowUser {
  id: string;
  fullName: string;
  email: string;
}

export interface WorkflowFilters {
  softwareId?: string;
  projectId?: string;
  enabled?: boolean;
}

export interface LastRun {
  id: string;
  status: string;
  startedAt: Date;
  finishedAt: Date | null;
}

export type WorkflowListRow = CompanyWorkflow & {
  software: { id: string; name: string } | null;
  project: { id: string; name: string } | null;
  members: { role: string }[];
  runs: LastRun[];
};

export type WorkflowDetailRow = CompanyWorkflow & {
  software: { id: string; name: string } | null;
  project: { id: string; name: string } | null;
  createdBy: WorkflowUser;
  members: (CompanyWorkflowMember & { user: WorkflowUser })[];
  runs: LastRun[];
};

export type NewRun = Prisma.CompanyWorkflowRunUncheckedCreateInput;

/** Um workflow com execuções em fila (a mais antiga em `oldest`). */
export interface QueuedWorkflow {
  workflowId: string;
  companyId: string;
  maxParallel: number;
  oldest: Date;
}

/** O que os helpers dos workflows pedem à base (a implementação está em `prisma/`). */
export interface WorkflowRepository {
  findWorkflows(
    companyId: string,
    userId: string,
    all: boolean,
    filters: WorkflowFilters,
  ): Promise<WorkflowListRow[]>;
  findWorkflow(id: string): Promise<CompanyWorkflow | null>;
  findWorkflowDetail(id: string): Promise<WorkflowDetailRow | null>;
  findMembership(
    workflowId: string,
    userId: string,
  ): Promise<CompanyWorkflowMember | null>;
  createRun(data: NewRun): Promise<CompanyWorkflowRun>;
  startTriggeredRuns(
    workflowId: string,
    triggerVersion: number,
    runs: NewRun[],
    triggerState: Prisma.InputJsonValue,
  ): Promise<boolean>;
  countOwners(workflowId: string): Promise<number>;
}
