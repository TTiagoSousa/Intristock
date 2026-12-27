import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from './repositories/prisma/prisma-company-project-repository';
import { PrismaProjectTaskRepository } from './repositories/prisma/prisma-project-task-repository';
import {
  AddProjectMemberDto,
  CreateCycleDto,
  CreateModuleDto,
  CreateProjectDto,
  CreateStateDto,
  CreateTaskDto,
  LinkDto,
  RelationDto,
  TaskFilterDto,
  UpdateCycleDto,
  UpdateModuleDto,
  UpdateProjectDto,
  UpdateProjectMemberDto,
  UpdateStateDto,
  UpdateTaskDto,
} from './dto/company-project.dto';
import { ProjectDeps } from './helpers/projectDeps';
import { findProjects } from './helpers/findProjects';
import { createProject } from './helpers/createProject';
import { findProject } from './helpers/findProject';
import { findProjectOptions } from './helpers/findProjectOptions';
import { updateProject } from './helpers/updateProject';
import { deleteProject } from './helpers/deleteProject';
import { addProjectMember } from './helpers/addProjectMember';
import { updateProjectMember } from './helpers/updateProjectMember';
import { removeProjectMember } from './helpers/removeProjectMember';
import { createProjectState } from './helpers/createProjectState';
import { updateProjectState } from './helpers/updateProjectState';
import { deleteProjectState } from './helpers/deleteProjectState';
import { reorderProjectStates } from './helpers/reorderProjectStates';
import { createProjectModule } from './helpers/createProjectModule';
import { updateProjectModule } from './helpers/updateProjectModule';
import { deleteProjectModule } from './helpers/deleteProjectModule';
import { createProjectCycle } from './helpers/createProjectCycle';
import { updateProjectCycle } from './helpers/updateProjectCycle';
import { deleteProjectCycle } from './helpers/deleteProjectCycle';
import { pinProject } from './helpers/pinProject';
import { unpinProject } from './helpers/unpinProject';
import { findPinnedProjects } from './helpers/findPinnedProjects';
import { findProjectTasks } from './helpers/findProjectTasks';
import { findProjectTask } from './helpers/findProjectTask';
import { createProjectTask } from './helpers/createProjectTask';
import { updateProjectTask } from './helpers/updateProjectTask';
import { deleteProjectTask } from './helpers/deleteProjectTask';
import { addTaskComment } from './helpers/addTaskComment';
import { updateTaskComment } from './helpers/updateTaskComment';
import { deleteTaskComment } from './helpers/deleteTaskComment';
import { addTaskLink } from './helpers/addTaskLink';
import { removeTaskLink } from './helpers/removeTaskLink';
import { addTaskRelation } from './helpers/addTaskRelation';
import { removeTaskRelation } from './helpers/removeTaskRelation';

@Injectable()
export class CompanyProjectService {
  private readonly deps: ProjectDeps;

  constructor(
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly projectRepository: PrismaCompanyProjectRepository,
    taskRepository: PrismaProjectTaskRepository,
  ) {
    this.deps = { companyRepository, projectRepository, taskRepository };
  }

  // ── Projetos ──────────────────────────────────────────────────────────

  findAll(userId: string, companyId: string) {
    return findProjects(
      userId,
      companyId,
      this.companyRepository,
      this.projectRepository,
    );
  }

  create(userId: string, companyId: string, dto: CreateProjectDto) {
    return createProject(
      userId,
      companyId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  findOne(userId: string, companyId: string, projectId: string) {
    return findProject(
      userId,
      companyId,
      projectId,
      this.companyRepository,
      this.projectRepository,
    );
  }

  options(userId: string, companyId: string, projectId: string) {
    return findProjectOptions(
      userId,
      companyId,
      projectId,
      this.companyRepository,
      this.projectRepository,
    );
  }

  update(
    userId: string,
    companyId: string,
    projectId: string,
    dto: UpdateProjectDto,
  ) {
    return updateProject(
      userId,
      companyId,
      projectId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  remove(userId: string, companyId: string, projectId: string) {
    return deleteProject(
      userId,
      companyId,
      projectId,
      this.companyRepository,
      this.projectRepository,
    );
  }

  pin(userId: string, companyId: string, projectId: string) {
    return pinProject(
      userId,
      companyId,
      projectId,
      this.companyRepository,
      this.projectRepository,
    );
  }

  unpin(userId: string, projectId: string) {
    return unpinProject(userId, projectId, this.projectRepository);
  }

  pinned(userId: string) {
    return findPinnedProjects(userId, this.projectRepository);
  }

  // ── Membros ───────────────────────────────────────────────────────────

  addMember(
    userId: string,
    companyId: string,
    projectId: string,
    dto: AddProjectMemberDto,
  ) {
    return addProjectMember(
      userId,
      companyId,
      projectId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  updateMember(
    userId: string,
    companyId: string,
    projectId: string,
    memberId: string,
    dto: UpdateProjectMemberDto,
  ) {
    return updateProjectMember(
      userId,
      companyId,
      projectId,
      memberId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  removeMember(
    userId: string,
    companyId: string,
    projectId: string,
    memberId: string,
  ) {
    return removeProjectMember(
      userId,
      companyId,
      projectId,
      memberId,
      this.companyRepository,
      this.projectRepository,
    );
  }

  // ── Colunas, módulos e ciclos ─────────────────────────────────────────

  createState(
    userId: string,
    companyId: string,
    projectId: string,
    dto: CreateStateDto,
  ) {
    return createProjectState(
      userId,
      companyId,
      projectId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  updateState(
    userId: string,
    companyId: string,
    projectId: string,
    stateId: string,
    dto: UpdateStateDto,
  ) {
    return updateProjectState(
      userId,
      companyId,
      projectId,
      stateId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  removeState(
    userId: string,
    companyId: string,
    projectId: string,
    stateId: string,
    moveTo?: string,
  ) {
    return deleteProjectState(
      userId,
      companyId,
      projectId,
      stateId,
      moveTo,
      this.companyRepository,
      this.projectRepository,
    );
  }

  reorderStates(
    userId: string,
    companyId: string,
    projectId: string,
    ids: string[],
  ) {
    return reorderProjectStates(
      userId,
      companyId,
      projectId,
      ids,
      this.companyRepository,
      this.projectRepository,
    );
  }

  createModule(
    userId: string,
    companyId: string,
    projectId: string,
    dto: CreateModuleDto,
  ) {
    return createProjectModule(
      userId,
      companyId,
      projectId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  updateModule(
    userId: string,
    companyId: string,
    projectId: string,
    moduleId: string,
    dto: UpdateModuleDto,
  ) {
    return updateProjectModule(
      userId,
      companyId,
      projectId,
      moduleId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  removeModule(
    userId: string,
    companyId: string,
    projectId: string,
    moduleId: string,
  ) {
    return deleteProjectModule(
      userId,
      companyId,
      projectId,
      moduleId,
      this.companyRepository,
      this.projectRepository,
    );
  }

  createCycle(
    userId: string,
    companyId: string,
    projectId: string,
    dto: CreateCycleDto,
  ) {
    return createProjectCycle(
      userId,
      companyId,
      projectId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  updateCycle(
    userId: string,
    companyId: string,
    projectId: string,
    cycleId: string,
    dto: UpdateCycleDto,
  ) {
    return updateProjectCycle(
      userId,
      companyId,
      projectId,
      cycleId,
      dto,
      this.companyRepository,
      this.projectRepository,
    );
  }

  removeCycle(
    userId: string,
    companyId: string,
    projectId: string,
    cycleId: string,
  ) {
    return deleteProjectCycle(
      userId,
      companyId,
      projectId,
      cycleId,
      this.companyRepository,
      this.projectRepository,
    );
  }

  // ── Tarefas ───────────────────────────────────────────────────────────

  findTasks(
    userId: string,
    companyId: string,
    projectId: string,
    filter: TaskFilterDto,
  ) {
    return findProjectTasks(userId, companyId, projectId, filter, this.deps);
  }

  findTask(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
  ) {
    return findProjectTask(userId, companyId, projectId, taskId, this.deps);
  }

  createTask(
    userId: string,
    companyId: string,
    projectId: string,
    dto: CreateTaskDto,
  ) {
    return createProjectTask(userId, companyId, projectId, dto, this.deps);
  }

  updateTask(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
    dto: UpdateTaskDto,
  ) {
    return updateProjectTask(
      userId,
      companyId,
      projectId,
      taskId,
      dto,
      this.deps,
    );
  }

  removeTask(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
  ) {
    return deleteProjectTask(userId, companyId, projectId, taskId, this.deps);
  }

  addComment(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
    body: string,
  ) {
    return addTaskComment(
      userId,
      companyId,
      projectId,
      taskId,
      body,
      this.deps,
    );
  }

  updateComment(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
    commentId: string,
    body: string,
  ) {
    return updateTaskComment(
      userId,
      companyId,
      projectId,
      taskId,
      commentId,
      body,
      this.deps,
    );
  }

  removeComment(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
    commentId: string,
  ) {
    return deleteTaskComment(
      userId,
      companyId,
      projectId,
      taskId,
      commentId,
      this.deps,
    );
  }

  addLink(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
    dto: LinkDto,
  ) {
    return addTaskLink(userId, companyId, projectId, taskId, dto, this.deps);
  }

  removeLink(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
    linkId: string,
  ) {
    return removeTaskLink(
      userId,
      companyId,
      projectId,
      taskId,
      linkId,
      this.deps,
    );
  }

  addRelation(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
    dto: RelationDto,
  ) {
    return addTaskRelation(
      userId,
      companyId,
      projectId,
      taskId,
      dto,
      this.deps,
    );
  }

  removeRelation(
    userId: string,
    companyId: string,
    projectId: string,
    taskId: string,
    relationId: string,
  ) {
    return removeTaskRelation(
      userId,
      companyId,
      projectId,
      taskId,
      relationId,
      this.deps,
    );
  }
}
