import {
  createTask,
  deleteTask,
  listTaskLists,
  listTasks,
  updateTask,
  taskDue,
} from 'src/google/clients/tasksClient';
import { configFlag, configNumber, configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';
import {
  GOOGLE_READ,
  GOOGLE_WRITE,
  googleAccountField,
  googleToken,
  requiredId,
} from './googleNode';

const listField = {
  key: 'listId',
  kind: 'text' as const,
  template: true,
  required: true,
  maxLength: 200,
};
const taskField = {
  key: 'taskId',
  kind: 'text' as const,
  template: true,
  required: true,
  maxLength: 200,
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A data limite de um campo (`AAAA-MM-DD`, com fichas); vazia: sem data; outra coisa: falha. */
function dueOf(value: string): string | undefined {
  if (!value) return undefined;
  const day = value.slice(0, 10);
  if (!DAY.test(day))
    throw new Error(`Data limite inválida: ${value} (AAAA-MM-DD)`);
  return day;
}

/** As listas de tarefas da conta. */
export const tasksLists: NodeDefinition = {
  type: 'tasks.lists',
  category: 'tasks',
  app: 'tasks',
  ports: ['out'],
  permissions: GOOGLE_READ,
  config: [googleAccountField('tasks')],
  run: async (ctx) => {
    const lists = await listTaskLists(await googleToken(ctx, 'tasks'));
    return { output: { lists, count: lists.length } };
  },
};

/** As tarefas de uma lista (as concluídas só com `showCompleted`). */
export const tasksList: NodeDefinition = {
  type: 'tasks.list',
  category: 'tasks',
  app: 'tasks',
  ports: ['out'],
  permissions: GOOGLE_READ,
  config: [
    googleAccountField('tasks'),
    listField,
    { key: 'showCompleted', kind: 'boolean', default: false },
    { key: 'limit', kind: 'number', default: 50, min: 1, max: 500 },
  ],
  run: async (ctx) => {
    const tasks = await listTasks(
      await googleToken(ctx, 'tasks'),
      requiredId(ctx, 'listId', 'a lista'),
      {
        showCompleted: configFlag(ctx, 'showCompleted'),
        limit: configNumber(ctx, 'limit', 50, 1, 500),
      },
    );
    return { output: { tasks, count: tasks.length } };
  },
};

/** Uma tarefa nova numa lista. */
export const tasksCreate: NodeDefinition = {
  type: 'tasks.create',
  category: 'tasks',
  app: 'tasks',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('tasks'),
    listField,
    {
      key: 'title',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 1024,
    },
    { key: 'notes', kind: 'textarea', template: true, maxLength: 8000 },
    { key: 'due', kind: 'text', template: true, maxLength: 40 },
  ],
  run: async (ctx) => {
    const title = configText(ctx, 'title', 1024);
    if (!title) throw new Error('A tarefa ficou sem título');
    const due = dueOf(configText(ctx, 'due', 40));
    const token = await googleToken(ctx, 'tasks');
    const task = await createTask(token, requiredId(ctx, 'listId', 'a lista'), {
      title,
      notes: configText(ctx, 'notes', 8000) || undefined,
      due,
    });
    return { output: { task } };
  },
};

/** Marca uma tarefa como concluída (ou, com `reopen`, por fazer). */
export const tasksComplete: NodeDefinition = {
  type: 'tasks.complete',
  category: 'tasks',
  app: 'tasks',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('tasks'),
    listField,
    taskField,
    { key: 'reopen', kind: 'boolean', default: false },
  ],
  run: async (ctx) => {
    const reopen = configFlag(ctx, 'reopen');
    const task = await updateTask(
      await googleToken(ctx, 'tasks'),
      requiredId(ctx, 'listId', 'a lista'),
      requiredId(ctx, 'taskId', 'a tarefa'),
      reopen
        ? { status: 'needsAction', completed: null }
        : { status: 'completed' },
    );
    return { output: { task } };
  },
};

/** Muda o título, as notas ou a data de uma tarefa (o que fica vazio não muda). */
export const tasksUpdate: NodeDefinition = {
  type: 'tasks.update',
  category: 'tasks',
  app: 'tasks',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('tasks'),
    listField,
    taskField,
    { key: 'title', kind: 'text', template: true, maxLength: 1024 },
    { key: 'notes', kind: 'textarea', template: true, maxLength: 8000 },
    { key: 'due', kind: 'text', template: true, maxLength: 40 },
  ],
  run: async (ctx) => {
    const title = configText(ctx, 'title', 1024);
    const notes = configText(ctx, 'notes', 8000);
    const due = dueOf(configText(ctx, 'due', 40));
    const patch = {
      ...(title ? { title } : {}),
      ...(notes ? { notes } : {}),
      ...(due ? { due: taskDue(due) } : {}),
    };
    if (!Object.keys(patch).length)
      throw new Error('Nada a mudar: o título, as notas e a data estão vazios');
    const task = await updateTask(
      await googleToken(ctx, 'tasks'),
      requiredId(ctx, 'listId', 'a lista'),
      requiredId(ctx, 'taskId', 'a tarefa'),
      patch,
    );
    return { output: { task } };
  },
};

/** Apaga uma tarefa. */
export const tasksDelete: NodeDefinition = {
  type: 'tasks.delete',
  category: 'tasks',
  app: 'tasks',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [googleAccountField('tasks'), listField, taskField],
  run: async (ctx) => {
    const listId = requiredId(ctx, 'listId', 'a lista');
    const taskId = requiredId(ctx, 'taskId', 'a tarefa');
    await deleteTask(await googleToken(ctx, 'tasks'), listId, taskId);
    return { output: { taskId, deleted: true } };
  },
};
