import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage } from '../useAsyncRequest';
import type { Project_Detail, Project_Summary } from './projectTypes';

export interface New_Project {
  name: string;
  identifier?: string;
  description?: string;
  color?: number;
  softwareId?: string | null;
}

/** Os projetos que a pessoa vê numa empresa, e criar um novo. */
export const useProjects = (companyId: string | undefined) => {
  const [projects, setProjects] = useState<Project_Summary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!companyId) return;
    try {
      const response = await http.get<Project_Summary[]>(End_Points.Company_Projects_Endpoint(companyId));
      setProjects(response.data);
      setError(null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return;
    let alive = true;
    http
      .get<Project_Summary[]>(End_Points.Company_Projects_Endpoint(companyId))
      .then((response) => {
        if (!alive) return;
        setProjects(response.data);
        setError(null);
      })
      .catch((reason) => alive && setError(getErrorMessage(reason)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [companyId]);

  const create = async (input: New_Project) => {
    const response = await http.post<Project_Detail>(End_Points.Company_Projects_Endpoint(companyId!), input);
    await reload();
    return response.data;
  };

  const setPinned = async (projectId: string, pinned: boolean) => {
    // Otimista: a estrela muda já
    setProjects((list) => list.map((item) => (item.id === projectId ? { ...item, pinned } : item)));
    const path = `${projectId}/pin`;
    try {
      if (pinned) await http.post(End_Points.Company_Projects_Endpoint(companyId!, path));
      else await http.delete(End_Points.Company_Projects_Endpoint(companyId!, path));
    } catch (reason) {
      setProjects((list) => list.map((item) => (item.id === projectId ? { ...item, pinned: !pinned } : item)));
      throw reason;
    }
  };

  return { projects, loading, error, reload, create, setPinned };
};
