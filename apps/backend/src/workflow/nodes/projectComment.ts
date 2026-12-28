import { isUniqueConflict } from '../helpers/isUniqueConflict';
import { NodeDefinition } from './nodeTypes';
import {
  externalIdsOf,
  findTaskByExternalIds,
  projectOfWorkflow,
} from './projectAccess';

/** A chave do comentário: a mesma numa repetição e depois de um reinício. */
export const commentKeyOf = (originRunId: string, nodeId: string) =>
  `run:${originRunId}:${nodeId}`;

/**
 * Comenta na tarefa com este `externalId` (por omissão a da issue ou do PR do gatilho).
 * É idempotente: o comentário leva a chave `run:<execução de origem>:<nó>`, por isso
 * correr o passo outra vez (um reinício, uma repetição) não o escreve duas vezes.
 */
export const projectComment: NodeDefinition = {
  type: 'project.comment',
  category: 'projects',
  app: 'projects',
  modules: ['projects'],
  sideEffects: true,
  ports: ['out'],
  config: [
    { key: 'projectId', kind: 'project', required: true },
    { key: 'externalId', kind: 'text', template: true, maxLength: 300 },
    {
      key: 'body',
      kind: 'textarea',
      template: true,
      required: true,
      maxLength: 20000,
    },
  ],
  run: async (ctx) => {
    const projectId = await projectOfWorkflow(ctx);
    const ids = externalIdsOf(ctx);
    if (!ids.length)
      throw new Error('Não há tarefa de origem para comentar (falta o id)');
    const found = await findTaskByExternalIds(ctx, projectId, ids);
    if (!found) throw new Error(`Não há tarefa com o id ${ids[0]}`);
    const body = ctx.render(ctx.config.body).trim();
    if (!body) throw new Error('O comentário ficou vazio');
    const externalKey = commentKeyOf(ctx.originRunId, ctx.node.id);
    ctx.signal.throwIfAborted();
    let created = true;
    try {
      await ctx.deps.tasks.addAutomationComment(
        found.task.id,
        'workflow',
        body,
        externalKey,
      );
    } catch (error) {
      if (!isUniqueConflict(error)) throw error;
      created = false;
    }
    return {
      output: {
        taskId: found.task.id,
        externalId: found.externalId,
        created,
      },
    };
  },
};
