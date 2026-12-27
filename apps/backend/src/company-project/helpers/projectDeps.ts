import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { PrismaProjectTaskRepository } from '../repositories/prisma/prisma-project-task-repository';

/** Os repositórios que os helpers das tarefas usam. */
export interface ProjectDeps {
  companyRepository: PrismaCompanyRepository;
  projectRepository: PrismaCompanyProjectRepository;
  taskRepository: PrismaProjectTaskRepository;
}
