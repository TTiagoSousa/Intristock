import { BadRequestException, NotFoundException } from '@nestjs/common';
import { COMMENT_MAX, AutomationActor } from './projectConstants';
import { ProjectDeps } from './projectDeps';

/**
 * Um comentário de um workflow ou do GitHub numa tarefa (sem pessoa: `author` diz quem).
 * Com `externalKey` é único na tarefa: o mesmo outra vez dá o conflito P2002.
 */
export async function addAutomationComment(
  taskId: string,
  author: AutomationActor,
  body: string,
  deps: ProjectDeps,
  externalKey: string | null = null,
) {
  const task = await deps.taskRepository.findTask(taskId);
  if (!task) throw new NotFoundException('Esta tarefa já não existe');
  const text = body.trim().slice(0, COMMENT_MAX);
  if (!text) throw new BadRequestException('O comentário está vazio');
  return deps.taskRepository.createComment(
    { taskId, userId: null, author, body: text, externalKey },
    { userId: null, actor: author, kind: 'comment' },
  );
}
