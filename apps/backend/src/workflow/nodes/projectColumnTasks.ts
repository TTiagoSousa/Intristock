import { NodeContext, TaskSummary } from './nodeTypes';
import { projectOfWorkflow } from './projectAccess';

/** As tarefas da coluna do passo (o projeto visto outra vez: da empresa e sem arquivo). */
export async function columnTasks(
  ctx: NodeContext,
  take: number,
): Promise<{ rows: TaskSummary[]; total: number }> {
  const projectId = await projectOfWorkflow(ctx);
  const stateId =
    typeof ctx.config.stateId === 'string' ? ctx.config.stateId : '';
  if (!stateId) throw new Error('Falta escolher a coluna');
  if (!ctx.deps.tasksInState)
    throw new Error('As tarefas dos projetos não estão disponíveis');
  return ctx.deps.tasksInState(projectId, stateId, take);
}
