import { BadRequestException } from '@nestjs/common';
import { RelationDto } from '../dto/company-project.dto';
import { assertProjectAccess } from './assertProjectAccess';
import { findOwnTask } from './findOwnTask';
import { findRelatedTask } from './findRelatedTask';
import { ProjectDeps } from './projectDeps';

/**
 * Liga duas tarefas: `blocks` (esta bloqueia a outra; com `direction` "to", a outra
 * bloqueia esta), `relates` ou `duplicates`. Repetir é um 409.
 */
export async function addTaskRelation(
  userId: string,
  companyId: string,
  projectId: string,
  taskId: string,
  dto: RelationDto,
  deps: ProjectDeps,
) {
  const { company } = await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'edit',
    deps.companyRepository,
    deps.projectRepository,
  );
  await findOwnTask(projectId, taskId, deps.taskRepository);
  const other = await findRelatedTask(userId, company, dto, deps);
  if (other.task.id === taskId)
    throw new BadRequestException(
      'Uma tarefa não se relaciona com ela própria',
    );

  const direction = dto.kind === 'relates' ? 'from' : (dto.direction ?? 'from');
  const [fromId, toId] =
    direction === 'from' ? [taskId, other.task.id] : [other.task.id, taskId];
  return deps.taskRepository.createRelation(
    taskId,
    { fromId, toId, kind: dto.kind },
    {
      userId,
      actor: 'user',
      kind: 'relation_added',
      data: { kind: dto.kind, direction, key: other.key },
    },
  );
}
