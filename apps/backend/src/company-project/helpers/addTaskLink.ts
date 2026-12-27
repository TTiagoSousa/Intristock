import { BadRequestException } from '@nestjs/common';
import { LinkDto } from '../dto/company-project.dto';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnTask } from './findOwnTask';
import { ProjectDeps } from './projectDeps';

/** Um link numa tarefa (só http e https). Sem título, fica o endereço. */
export async function addTaskLink(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  dto: LinkDto,
  deps: ProjectDeps,
) {
  await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'edit',
    deps.companyRepository,
    deps.projectRepository,
  );
  await findOwnTask(projectId, taskId, deps.taskRepository);
  let url: URL;
  try {
    url = new URL(dto.url.trim());
  } catch {
    throw new BadRequestException('O link não é um endereço válido');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BadRequestException(
      'O link tem de começar por http:// ou https://',
    );
  }
  const title = dto.title?.trim() || url.host;
  return deps.taskRepository.createLink(
    { taskId, title, url: url.toString() },
    { userId, actor: 'user', kind: 'link_added', data: { title } },
  );
}
