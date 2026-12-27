import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { getErrorMessage } from '../useAsyncRequest';
import type { Project_Task_Detail, Relation_Kind, Task_Input } from './projectTypes';

/**
 * Uma tarefa aberta no painel: os campos, os comentários, os links, as relações e o
 * histórico. `base` é o caminho do projeto (`/company/:id/projects/:pid`).
 */
export const useProjectTask = (base: string | null, taskId: string | null, onChanged: () => void) => {
  const [task, setTask] = useState<Project_Task_Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const url = base && taskId ? `${base}/tasks/${taskId}` : null;

  const reload = useCallback(async () => {
    if (!url) return;
    try {
      const response = await http.get<Project_Task_Detail>(url);
      setTask(response.data);
      setError(null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    http
      .get<Project_Task_Detail>(url)
      .then((response) => {
        if (!alive) return;
        setTask(response.data);
        setError(null);
      })
      .catch((reason) => alive && setError(getErrorMessage(reason)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [url]);

  // Cada mudança relê o detalhe (o histórico) e avisa a página (o cartão no quadro)
  const after = async <T>(request: Promise<T>) => {
    const result = await request;
    await reload();
    onChanged();
    return result;
  };

  return {
    task,
    loading,
    error,
    reload,
    save: (input: Task_Input) => after(http.patch(url!, input)),
    remove: () => http.delete(url!).then(onChanged),
    addComment: (body: string) => after(http.post(`${url}/comments`, { body })),
    editComment: (commentId: string, body: string) => after(http.patch(`${url}/comments/${commentId}`, { body })),
    removeComment: (commentId: string) => after(http.delete(`${url}/comments/${commentId}`)),
    addLink: (link: { title?: string; url: string }) => after(http.post(`${url}/links`, link)),
    removeLink: (linkId: string) => after(http.delete(`${url}/links/${linkId}`)),
    addRelation: (input: { kind: Relation_Kind; direction: 'from' | 'to'; key: string }) =>
      after(http.post(`${url}/relations`, input)),
    removeRelation: (relationId: string) => after(http.delete(`${url}/relations/${relationId}`)),
    addSubtask: (title: string, stateId?: string) =>
      after(http.post(`${base}/tasks`, { title, parentId: taskId, ...(stateId ? { stateId } : {}) })),
  };
};
