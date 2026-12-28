import { NodeDefinition } from './nodeTypes';

/**
 * Corre quando uma tarefa do projeto entra na coluna escolhida (criada nela ou movida
 * para lá, e ainda lá quando o agendador a vê): uma vez por entrada, pelo registo de
 * atividade da tarefa. Dá a tarefa em `task` (e em `item`), com o `externalId`
 * `task:<id>`.
 */
export const triggerColumn: NodeDefinition = {
  type: 'trigger.column',
  category: 'trigger',
  app: 'projects',
  ports: ['out'],
  trigger: 'column',
  modules: ['projects'],
  config: [
    { key: 'projectId', kind: 'project', required: true },
    { key: 'stateId', kind: 'state', dependsOn: 'projectId', required: true },
  ],
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
