import { googleFetch, googleJson } from './googleFetch';

const TASKS_API = 'https://tasks.googleapis.com/tasks/v1';

export interface TaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTask {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  completed?: string;
  updated?: string;
  parent?: string;
  webViewLink?: string;
}

export async function listTaskLists(accessToken: string): Promise<TaskList[]> {
  const lists: TaskList[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ maxResults: '100' });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await googleJson<{
      items?: TaskList[];
      nextPageToken?: string;
    }>(
      await googleFetch(`${TASKS_API}/users/@me/lists?${params}`, accessToken),
      'O Google Tasks não deu as listas',
    );
    lists.push(...(data.items ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken && lists.length < 500);
  return lists;
}

/** As tarefas de uma lista (as concluídas só com `showCompleted`), até `limit`. */
export async function listTasks(
  accessToken: string,
  listId: string,
  input: { showCompleted: boolean; limit: number },
): Promise<GoogleTask[]> {
  const tasks: GoogleTask[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      maxResults: String(Math.min(100, input.limit - tasks.length)),
      showCompleted: String(input.showCompleted),
      showHidden: String(input.showCompleted),
    });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await googleJson<{
      items?: GoogleTask[];
      nextPageToken?: string;
    }>(
      await googleFetch(
        `${TASKS_API}/lists/${encodeURIComponent(listId)}/tasks?${params}`,
        accessToken,
      ),
      'O Google Tasks não deu as tarefas',
    );
    tasks.push(...(data.items ?? []));
    pageToken = tasks.length < input.limit ? data.nextPageToken : undefined;
  } while (pageToken);
  return tasks.slice(0, input.limit);
}

/** A data limite como o Tasks a quer (só o dia conta: meia-noite UTC). */
export const taskDue = (day: string) => `${day}T00:00:00.000Z`;

export async function createTask(
  accessToken: string,
  listId: string,
  input: { title: string; notes?: string; due?: string },
): Promise<GoogleTask> {
  return googleJson(
    await googleFetch(
      `${TASKS_API}/lists/${encodeURIComponent(listId)}/tasks`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          title: input.title,
          ...(input.notes ? { notes: input.notes } : {}),
          ...(input.due ? { due: taskDue(input.due) } : {}),
        }),
      },
    ),
    'O Google Tasks não criou a tarefa',
  );
}

export async function updateTask(
  accessToken: string,
  listId: string,
  taskId: string,
  patch: Partial<Pick<GoogleTask, 'title' | 'notes' | 'status' | 'due'>> & {
    completed?: string | null;
  },
): Promise<GoogleTask> {
  return googleJson(
    await googleFetch(
      `${TASKS_API}/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`,
      accessToken,
      { method: 'PATCH', body: JSON.stringify(patch) },
    ),
    'O Google Tasks não mudou a tarefa',
  );
}

export async function deleteTask(
  accessToken: string,
  listId: string,
  taskId: string,
): Promise<void> {
  await googleJson(
    await googleFetch(
      `${TASKS_API}/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`,
      accessToken,
      { method: 'DELETE' },
    ),
    'O Google Tasks não apagou a tarefa',
  );
}
