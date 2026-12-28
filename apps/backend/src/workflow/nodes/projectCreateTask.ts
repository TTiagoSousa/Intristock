import { TASK_PRIORITIES } from 'src/company-project/helpers/projectConstants';
import { cleanLabels } from '../helpers/cleanLabels';
import { NodeDefinition } from './nodeTypes';
import {
  externalIdsOf,
  findTaskByExternalIds,
  projectOfWorkflow,
} from './projectAccess';

/**
 * Cria uma tarefa num projeto da empresa, com o título e a descrição feitos das fichas
 * (`{{issue.title}}`, `{{issue.url}}`). É idempotente: com uma issue ou um PR o
 * `externalId` é o dele (`issue:<id do repositório no GitHub>:<número>`; a tarefa com o
 * id antigo, `issue:<dono/repo>:<número>`, também conta), à mão o da execução de origem
 * e do nó — a mesma não entra duas vezes, nem depois de um reinício ou numa repetição.
 */
export const projectCreateTask: NodeDefinition = {
  type: 'project.create_task',
  category: 'projects',
  app: 'projects',
  modules: ['projects'],
  sideEffects: true,
  ports: ['out'],
  config: [
    { key: 'projectId', kind: 'project', required: true },
    { key: 'stateId', kind: 'state', dependsOn: 'projectId' },
    { key: 'priority', kind: 'priority', default: 'none' },
    { key: 'labels', kind: 'labels', default: [] },
    {
      key: 'title',
      kind: 'text',
      template: true,
      required: true,
      default: '{{item.title}}',
      maxLength: 300,
    },
    {
      key: 'description',
      kind: 'textarea',
      template: true,
      default: '{{item.url}}\n\n{{item.body}}',
      maxLength: 50000,
    },
  ],
  validate: (config) =>
    config.priority !== undefined &&
    config.priority !== '' &&
    !(TASK_PRIORITIES as readonly unknown[]).includes(config.priority)
      ? ['priority']
      : [],
  run: async (ctx) => {
    const projectId = await projectOfWorkflow(ctx);
    const title = ctx.render(ctx.config.title).trim().slice(0, 300);
    if (!title) throw new Error('O título da tarefa ficou vazio');
    const fromTrigger = typeof ctx.data.externalId === 'string';
    const ids = externalIdsOf(ctx);
    // Uma tarefa de antes com o id antigo: é essa (volta como está)
    const legacy =
      ids.length > 1
        ? await findTaskByExternalIds(ctx, projectId, ids.slice(1))
        : null;
    const externalId =
      legacy?.externalId ?? ids[0] ?? `run:${ctx.originRunId}:${ctx.node.id}`;
    const item = ctx.data.item as { url?: string } | undefined;
    ctx.signal.throwIfAborted();
    const task = await ctx.deps.tasks.createTaskFromAutomation({
      projectId,
      stateId:
        typeof ctx.config.stateId === 'string' && ctx.config.stateId
          ? ctx.config.stateId
          : null,
      title,
      description: ctx.render(ctx.config.description),
      priority:
        typeof ctx.config.priority === 'string' && ctx.config.priority
          ? ctx.config.priority
          : undefined,
      labels: cleanLabels(ctx.config.labels),
      source: fromTrigger ? 'github' : 'workflow',
      externalId,
      externalUrl: typeof item?.url === 'string' ? item.url : null,
    });
    return {
      output: {
        taskId: task.id,
        key: task.key,
        title: task.title,
        created: task.created,
        externalId,
      },
    };
  },
};
