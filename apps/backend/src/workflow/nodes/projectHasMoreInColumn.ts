import { NodeDefinition } from './nodeTypes';
import { columnTasks } from './projectColumnTasks';

/** Se ainda há tarefas numa coluna: `yes` (com quantas) ou `no`. */
export const projectHasMoreInColumn: NodeDefinition = {
  type: 'project.has_more_in_column',
  category: 'projects',
  app: 'projects',
  ports: ['yes', 'no'],
  modules: ['projects'],
  config: [
    { key: 'projectId', kind: 'project', required: true },
    { key: 'stateId', kind: 'state', dependsOn: 'projectId', required: true },
  ],
  run: async (ctx) => {
    const { total } = await columnTasks(ctx, 1);
    return { port: total ? 'yes' : 'no', output: { count: total } };
  },
};
