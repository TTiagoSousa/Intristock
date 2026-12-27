import { useCallback, useEffect, useRef, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage, isCanceled } from '../useAsyncRequest';
import type { Project_Detail, Project_Task, Task_Filters, Task_Input } from './projectTypes';

const cleanFilters = (filters: Task_Filters) =>
  Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== ''));

/**
 * Um projeto aberto: as definições (colunas, módulos, ciclos, membros) e as tarefas com
 * os filtros. Mover uma tarefa é otimista: o cartão muda logo e volta atrás se falhar.
 */
export const useProject = (companyId: string | undefined, projectId: string | undefined, filters: Task_Filters) => {
  const [project, setProject] = useState<Project_Detail | null>(null);
  const [tasks, setTasks] = useState<Project_Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const tasksRequest = useRef<AbortController | null>(null);
  const filterKey = JSON.stringify(cleanFilters(filters));

  const path = useCallback(
    (rest = '') => End_Points.Company_Projects_Endpoint(companyId!, `${projectId}${rest}`),
    [companyId, projectId],
  );

  const reloadProject = useCallback(async () => {
    if (!companyId || !projectId) return;
    try {
      const response = await http.get<Project_Detail>(path());
      setProject(response.data);
      setError(null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [companyId, projectId, path]);

  const reloadTasks = useCallback(async () => {
    if (!companyId || !projectId) return;
    tasksRequest.current?.abort();
    const controller = new AbortController();
    tasksRequest.current = controller;
    try {
      const response = await http.get<Project_Task[]>(path('/tasks'), {
        params: JSON.parse(filterKey),
        signal: controller.signal,
      });
      setTasks(response.data);
    } catch (reason) {
      if (!isCanceled(reason)) setError(getErrorMessage(reason));
    }
  }, [companyId, projectId, path, filterKey]);

  useEffect(() => {
    if (!companyId || !projectId) return;
    let alive = true;
    http
      .get<Project_Detail>(End_Points.Company_Projects_Endpoint(companyId, projectId))
      .then((response) => {
        if (!alive) return;
        setProject(response.data);
        setError(null);
      })
      .catch((reason) => alive && setError(getErrorMessage(reason)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [companyId, projectId]);

  useEffect(() => {
    if (!companyId || !projectId) return;
    const controller = new AbortController();
    tasksRequest.current?.abort();
    tasksRequest.current = controller;
    http
      .get<Project_Task[]>(End_Points.Company_Projects_Endpoint(companyId, `${projectId}/tasks`), {
        params: JSON.parse(filterKey),
        signal: controller.signal,
      })
      .then((response) => setTasks(response.data))
      .catch((reason) => !isCanceled(reason) && setError(getErrorMessage(reason)));
    return () => controller.abort();
  }, [companyId, projectId, filterKey]);

  const createTask = async (input: Task_Input & { title: string }) => {
    const response = await http.post<Project_Task>(path('/tasks'), input);
    setTasks((list) => [...list, response.data]);
    return response.data;
  };

  const updateTask = async (taskId: string, input: Task_Input) => {
    const response = await http.patch<Project_Task>(path(`/tasks/${taskId}`), input);
    setTasks((list) => list.map((item) => (item.id === taskId ? response.data : item)));
    return response.data;
  };

  /** Arrastar: o cartão vai já para o sítio novo; com a resposta fica a posição do servidor. */
  const moveTask = async (
    task: Project_Task,
    stateId: string,
    placement: Pick<Task_Input, 'beforeId' | 'afterId' | 'position'>,
  ) => {
    const state = project?.states.find((item) => item.id === stateId);
    if (!state) return;
    const before = tasks;
    setTasks((list) =>
      list.map((item) =>
        item.id === task.id
          ? {
              ...item,
              state: { id: state.id, name: state.name, group: state.group, color: state.color },
              position: placement.position ?? item.position,
            }
          : item,
      ),
    );
    try {
      await updateTask(task.id, { stateId, beforeId: placement.beforeId, afterId: placement.afterId });
      // Uma coluna renumerada muda as posições das outras: lê-se outra vez
      if (placement.beforeId || placement.afterId) void reloadTasks();
    } catch (reason) {
      setTasks(before);
      throw reason;
    }
  };

  const deleteTask = async (taskId: string) => {
    await http.delete(path(`/tasks/${taskId}`));
    setTasks((list) => list.filter((item) => item.id !== taskId));
  };

  const setPinned = async (pinned: boolean) => {
    setProject((current) => (current ? { ...current, pinned } : current));
    try {
      if (pinned) await http.post(path('/pin'));
      else await http.delete(path('/pin'));
    } catch (reason) {
      setProject((current) => (current ? { ...current, pinned: !pinned } : current));
      throw reason;
    }
  };

  // Ao mudar de projeto sem sair da página, o de antes não se mostra
  const current = project?.id === projectId ? project : null;

  return {
    project: current,
    tasks: current ? tasks : [],
    loading: loading || (!current && !error),
    error,
    path,
    reloadProject,
    reloadTasks,
    createTask,
    updateTask,
    moveTask,
    deleteTask,
    setPinned,
  };
};
