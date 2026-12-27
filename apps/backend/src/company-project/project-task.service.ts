import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from './repositories/prisma/prisma-company-project-repository';
import { PrismaProjectTaskRepository } from './repositories/prisma/prisma-project-task-repository';
import {
  AutomationTaskInput,
  createTaskFromAutomation,
} from './helpers/createTaskFromAutomation';
import { moveTaskByExternalId } from './helpers/moveTaskByExternalId';
import { addAutomationComment } from './helpers/addAutomationComment';
import { AutomationActor } from './helpers/projectConstants';
import { ProjectDeps } from './helpers/projectDeps';

/**
 * As tarefas para os outros módulos (os workflows, o GitHub), sem pessoa nem pedido
 * HTTP: não verifica acesso — quem chama já sabe que o projeto é da empresa certa. O
 * histórico fica com o `actor` workflow ou github.
 */
@Injectable()
export class ProjectTaskService {
  private readonly deps: ProjectDeps;

  constructor(
    companyRepository: PrismaCompanyRepository,
    projectRepository: PrismaCompanyProjectRepository,
    taskRepository: PrismaProjectTaskRepository,
  ) {
    this.deps = { companyRepository, projectRepository, taskRepository };
  }

  /** Cria uma tarefa; com `externalId`, a que já existe volta como está (`created` falso). */
  createTaskFromAutomation(input: AutomationTaskInput) {
    return createTaskFromAutomation(input, this.deps);
  }

  /** Passa a tarefa com este `externalId` para a coluna `stateId` (null se não houver). */
  moveTaskByExternalId(
    projectId: string,
    externalId: string,
    stateId: string,
    actor: AutomationActor = 'workflow',
  ) {
    return moveTaskByExternalId(
      projectId,
      externalId,
      stateId,
      actor,
      this.deps,
    );
  }

  /** Um comentário de um workflow ou do GitHub (com `externalKey`, uma vez só). */
  addAutomationComment(
    taskId: string,
    author: AutomationActor,
    body: string,
    externalKey?: string | null,
  ) {
    return addAutomationComment(
      taskId,
      author,
      body,
      this.deps,
      externalKey ?? null,
    );
  }

  /** A tarefa com este `externalId` no projeto (ou null). */
  findTaskByExternalId(projectId: string, externalId: string) {
    return this.deps.taskRepository.findTaskByExternalId(projectId, externalId);
  }
}
