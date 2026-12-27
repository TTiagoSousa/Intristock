import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from 'src/company-project/repositories/prisma/prisma-company-project-repository';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';

/** Os repositórios que os helpers dos workflows usam. */
export interface WorkflowDeps {
  companyRepository: PrismaCompanyRepository;
  workflowRepository: PrismaWorkflowRepository;
  /** Para ver o papel de quem liga num projeto (o `assertProjectAccess` dos projetos). */
  projectRepository: PrismaCompanyProjectRepository;
}
