import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage } from '../useAsyncRequest';
import type { Workflow_Summary, Workflow_Transfer } from './workflowTypes';

export interface Workflow_List_Filters {
  softwareId?: string;
  projectId?: string;
  enabled?: '' | 'true' | 'false';
  status?: string;
}

/** Um modelo: a chave (os textos estão em `workflows.templates.<key>`) e os tipos dos passos. */
export interface Workflow_Template {
  key: string;
  nodeTypes: string[];
}

export interface New_Workflow {
  name: string;
  description?: string;
  trigger?: string;
  softwareId?: string;
  projectId?: string;
}

const clean = (filters: Workflow_List_Filters) =>
  Object.fromEntries(Object.entries(filters).filter(([, value]) => value));

/** Os workflows que a pessoa vê numa empresa (com os filtros), e criar um novo. */
export const useWorkflows = (companyId: string | undefined, filters: Workflow_List_Filters) => {
  const [workflows, setWorkflows] = useState<Workflow_Summary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(clean(filters));

  const request = useCallback(
    () =>
      companyId
        ? http.get<Workflow_Summary[]>(End_Points.Company_Workflows_Endpoint(companyId), {
            params: JSON.parse(key) as Record<string, string>,
          })
        : null,
    [companyId, key],
  );

  const load = useCallback(async () => {
    const pending = request();
    if (!pending) return;
    try {
      const response = await pending;
      setWorkflows(response.data);
      setError(null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    }
  }, [request]);

  useEffect(() => {
    let alive = true;
    request()
      ?.then((response) => {
        if (!alive) return;
        setWorkflows(response.data);
        setError(null);
      })
      .catch((reason: unknown) => alive && setError(getErrorMessage(reason)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [request]);

  const create = async (input: New_Workflow) => {
    const response = await http.post<{ id: string }>(End_Points.Company_Workflows_Endpoint(companyId!), input);
    return response.data;
  };

  // Um workflow de um ficheiro exportado (fica desligado)
  const importWorkflow = async (input: Workflow_Transfer) => {
    const response = await http.post<{ id: string }>(End_Points.Company_Workflows_Endpoint(companyId!, 'import'), input);
    return response.data;
  };

  // Os modelos (workflows prontos a criar) e um workflow a partir de um (fica desligado)
  const templates = async () =>
    (await http.get<Workflow_Template[]>(End_Points.Company_Workflows_Endpoint(companyId!, 'templates'))).data;
  const fromTemplate = async (key: string, input: { name: string; description?: string }) =>
    (await http.post<{ id: string }>(End_Points.Company_Workflows_Endpoint(companyId!, `templates/${key}`), input)).data;

  return { workflows, loading, error, reload: () => load(), create, importWorkflow, templates, fromTemplate };
};
