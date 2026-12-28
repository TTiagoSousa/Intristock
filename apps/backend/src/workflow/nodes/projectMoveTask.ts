import { NodeDefinition } from './nodeTypes';
import {
  externalIdsOf,
  findTaskByExternalIds,
  projectOfWorkflow,
} from './projectAccess';

/**
 * Passa para a coluna `stateId` a tarefa com este `externalId` (por omissão a da issue
 * ou do PR do gatilho, também pelo id antigo). Sem a tarefa segue com `moved` falso.
 */
export const projectMoveTask: NodeDefinition = {
  type: 'project.move_task',
  category: 'projects',
  app: 'projects',
  modules: ['projects'],
  sideEffects: true,
  ports: ['out'],
  config: [
    { key: 'projectId', kind: 'project', required: true },
    { key: 'stateId', kind: 'state', dependsOn: 'projectId', required: true },
    { key: 'externalId', kind: 'text', template: true, maxLength: 300 },
  ],
  run: async (ctx) => {
    const projectId = await projectOfWorkflow(ctx);
    const stateId =
      typeof ctx.config.stateId === 'string' ? ctx.config.stateId : '';
    if (!stateId) throw new Error('Falta escolher a coluna');
    const ids = externalIdsOf(ctx);
    if (!ids.length)
      throw new Error('Não há tarefa de origem para mover (falta o id)');
    const found = await findTaskByExternalIds(ctx, projectId, ids);
    if (!found) return { output: { moved: false, externalId: ids[0] } };
    ctx.signal.throwIfAborted();
    const moved = await ctx.deps.tasks.moveTaskByExternalId(
      projectId,
      found.externalId,
      stateId,
      'workflow',
    );
    return { output: { moved: moved !== null, externalId: found.externalId } };
  },
};
