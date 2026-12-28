import { NodeDefinition } from './nodeTypes';
import { columnTasks } from './projectColumnTasks';

/**
 * A primeira tarefa de uma coluna (a de cima): segue por `out` com ela em `task` e
 * quantas ficam depois; a coluna vazia segue por `empty`.
 */
export const projectNextFromColumn: NodeDefinition = {
  type: 'project.next_from_column',
  category: 'projects',
  app: 'projects',
  ports: ['out', 'empty'],
  modules: ['projects'],
  config: [
    { key: 'projectId', kind: 'project', required: true },
    { key: 'stateId', kind: 'state', dependsOn: 'projectId', required: true },
  ],
  run: async (ctx) => {
    const { rows, total } = await columnTasks(ctx, 1);
    const task = rows[0];
    if (!task) return { port: 'empty', output: { task: null, remaining: 0 } };
    return {
      port: 'out',
      output: {
        task,
        taskId: task.id,
        key: task.key,
        title: task.title,
        externalId: task.externalId ?? `task:${task.id}`,
        remaining: Math.max(0, total - 1),
      },
    };
  },
};
