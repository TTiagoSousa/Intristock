import { Injectable } from '@nestjs/common';
import { AppSettingService } from 'src/app-setting/app-setting.service';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from 'src/company-project/repositories/prisma/prisma-company-project-repository';
import { PrismaWorkflowRepository } from './repositories/prisma/prisma-workflow-repository';
import { WorkflowNodeDepsService } from './engine/workflow-node-deps.service';
import {
  AddWorkflowMemberDto,
  CreateWorkflowDto,
  ImportWorkflowDto,
  SimulateWorkflowDto,
  TemplateWorkflowDto,
  TestWorkflowNodeDto,
  UpdateWorkflowDto,
  UpdateWorkflowMemberDto,
  WorkflowListQueryDto,
  WorkflowRunsQueryDto,
} from './dto/workflow.dto';
import { WorkflowDeps } from './helpers/workflowDeps';
import { assertWorkflowsArea } from './helpers/assertWorkflowsArea';
import { registryView } from './nodes/nodeRegistry';
import { findWorkflows } from './helpers/findWorkflows';
import { createWorkflow } from './helpers/createWorkflow';
import { findWorkflowDetail } from './helpers/findWorkflowDetail';
import { updateWorkflow } from './helpers/updateWorkflow';
import { setWorkflowEnabled } from './helpers/setWorkflowEnabled';
import { deleteWorkflow } from './helpers/deleteWorkflow';
import { runWorkflowNow } from './helpers/runWorkflowNow';
import { findWorkflowRuns } from './helpers/findWorkflowRuns';
import { findCompanyWorkflowRuns } from './helpers/findCompanyWorkflowRuns';
import { findWorkflowRun } from './helpers/findWorkflowRun';
import { retryWorkflowRun } from './helpers/retryWorkflowRun';
import { cancelWorkflowRun } from './helpers/cancelWorkflowRun';
import { findWorkflowVersions } from './helpers/findWorkflowVersions';
import { restoreWorkflowVersion } from './helpers/restoreWorkflowVersion';
import { addWorkflowMember } from './helpers/addWorkflowMember';
import { updateWorkflowMember } from './helpers/updateWorkflowMember';
import { removeWorkflowMember } from './helpers/removeWorkflowMember';
import { findWorkflowOptions } from './helpers/findWorkflowOptions';
import { simulateWorkflow } from './helpers/simulateWorkflow';
import { importWorkflow } from './helpers/importWorkflow';
import { resumeWorkflowRun } from './helpers/resumeWorkflowRun';
import { testWorkflowNode } from './helpers/testWorkflowNode';
import { findWorkflowSamples } from './helpers/findWorkflowSamples';
import { findWorkflowAgenda } from './helpers/findWorkflowAgenda';
import {
  createWorkflowFromTemplate,
  listWorkflowTemplates,
} from './helpers/createWorkflowFromTemplate';

/** Os workflows de uma empresa (módulo `workflows`): cada rota passa ao helper dela. */
@Injectable()
export class WorkflowService {
  private readonly deps: WorkflowDeps;

  constructor(
    companyRepository: PrismaCompanyRepository,
    workflowRepository: PrismaWorkflowRepository,
    projectRepository: PrismaCompanyProjectRepository,
    private readonly nodeDeps: WorkflowNodeDepsService,
    private readonly appSettings: AppSettingService,
  ) {
    this.deps = { companyRepository, workflowRepository, projectRepository };
  }

  async nodes(userId: string, companyId: string) {
    await assertWorkflowsArea(userId, companyId, this.deps.companyRepository);
    // Os passos de IA só aparecem com a chave da Anthropic em Definições → APIs
    const aiAvailable = await this.appSettings
      .apiConfig('anthropic')
      .then(() => true)
      .catch(() => false);
    return registryView(aiAvailable);
  }

  options(userId: string, companyId: string) {
    return findWorkflowOptions(userId, companyId, this.deps);
  }

  findAll(userId: string, companyId: string, query: WorkflowListQueryDto) {
    return findWorkflows(userId, companyId, query, this.deps);
  }

  create(userId: string, companyId: string, dto: CreateWorkflowDto) {
    return createWorkflow(userId, companyId, dto, this.deps);
  }

  findOne(userId: string, companyId: string, workflowId: string) {
    return findWorkflowDetail(userId, companyId, workflowId, this.deps);
  }

  update(
    userId: string,
    companyId: string,
    workflowId: string,
    dto: UpdateWorkflowDto,
  ) {
    return updateWorkflow(userId, companyId, workflowId, dto, this.deps);
  }

  setEnabled(
    userId: string,
    companyId: string,
    workflowId: string,
    enabled: boolean,
  ) {
    return setWorkflowEnabled(
      userId,
      companyId,
      workflowId,
      enabled,
      this.deps,
    );
  }

  remove(userId: string, companyId: string, workflowId: string) {
    return deleteWorkflow(userId, companyId, workflowId, this.deps);
  }

  run(
    userId: string,
    companyId: string,
    workflowId: string,
    data?: Record<string, unknown>,
  ) {
    return runWorkflowNow(userId, companyId, workflowId, this.deps, data);
  }

  simulate(
    userId: string,
    companyId: string,
    workflowId: string,
    dto: SimulateWorkflowDto,
  ) {
    return simulateWorkflow(
      userId,
      companyId,
      workflowId,
      dto,
      this.deps,
      this.nodeDeps.deps,
    );
  }

  import(userId: string, companyId: string, dto: ImportWorkflowDto) {
    return importWorkflow(userId, companyId, dto, this.deps);
  }

  companyRuns(userId: string, companyId: string, query: WorkflowRunsQueryDto) {
    return findCompanyWorkflowRuns(userId, companyId, query, this.deps);
  }

  runs(
    userId: string,
    companyId: string,
    workflowId: string,
    query: WorkflowRunsQueryDto,
  ) {
    return findWorkflowRuns(userId, companyId, workflowId, query, this.deps);
  }

  findRun(
    userId: string,
    companyId: string,
    workflowId: string,
    runId: string,
  ) {
    return findWorkflowRun(userId, companyId, workflowId, runId, this.deps);
  }

  retry(
    userId: string,
    companyId: string,
    workflowId: string,
    runId: string,
    mode: 'retry' | 'rerun',
  ) {
    return retryWorkflowRun(
      userId,
      companyId,
      workflowId,
      runId,
      this.deps,
      mode,
    );
  }

  resume(userId: string, companyId: string, workflowId: string, runId: string) {
    return resumeWorkflowRun(userId, companyId, workflowId, runId, this.deps);
  }

  testNode(
    userId: string,
    companyId: string,
    workflowId: string,
    dto: TestWorkflowNodeDto,
  ) {
    return testWorkflowNode(
      userId,
      companyId,
      workflowId,
      dto,
      this.deps,
      this.nodeDeps.deps,
    );
  }

  samples(userId: string, companyId: string, workflowId: string) {
    return findWorkflowSamples(userId, companyId, workflowId, this.deps);
  }

  agenda(userId: string, companyId: string) {
    return findWorkflowAgenda(userId, companyId, this.deps);
  }

  async templates(userId: string, companyId: string) {
    await assertWorkflowsArea(userId, companyId, this.deps.companyRepository);
    return listWorkflowTemplates();
  }

  fromTemplate(
    userId: string,
    companyId: string,
    key: string,
    dto: TemplateWorkflowDto,
  ) {
    return createWorkflowFromTemplate(userId, companyId, key, dto, this.deps);
  }

  cancel(userId: string, companyId: string, workflowId: string, runId: string) {
    return cancelWorkflowRun(userId, companyId, workflowId, runId, this.deps);
  }

  versions(userId: string, companyId: string, workflowId: string) {
    return findWorkflowVersions(userId, companyId, workflowId, this.deps);
  }

  restore(
    userId: string,
    companyId: string,
    workflowId: string,
    versionId: string,
  ) {
    return restoreWorkflowVersion(
      userId,
      companyId,
      workflowId,
      versionId,
      this.deps,
    );
  }

  addMember(
    userId: string,
    companyId: string,
    workflowId: string,
    dto: AddWorkflowMemberDto,
  ) {
    return addWorkflowMember(userId, companyId, workflowId, dto, this.deps);
  }

  updateMember(
    userId: string,
    companyId: string,
    workflowId: string,
    memberId: string,
    dto: UpdateWorkflowMemberDto,
  ) {
    return updateWorkflowMember(
      userId,
      companyId,
      workflowId,
      memberId,
      dto,
      this.deps,
    );
  }

  removeMember(
    userId: string,
    companyId: string,
    workflowId: string,
    memberId: string,
  ) {
    return removeWorkflowMember(
      userId,
      companyId,
      workflowId,
      memberId,
      this.deps,
    );
  }
}
