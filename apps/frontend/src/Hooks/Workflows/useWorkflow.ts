import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage } from '../useAsyncRequest';
import type {
  Node_Test_Result,
  Simulation_Result,
  Workflow_Detail,
  Workflow_Edge,
  Workflow_Member,
  Workflow_Node,
  Workflow_Role,
  Workflow_Settings,
} from './workflowTypes';

export interface Workflow_Changes {
  name?: string;
  description?: string;
  softwareId?: string | null;
  projectId?: string | null;
  nodes?: Workflow_Node[];
  edges?: Workflow_Edge[];
  maxParallel?: number;
  settings?: Partial<Workflow_Settings>;
}

/** Um workflow e o que se faz com ele: guardar, ligar, correr, apagar, os membros e as versões. */
export const useWorkflow = (companyId: string | undefined, workflowId: string | undefined) => {
  const [workflow, setWorkflow] = useState<Workflow_Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const path = useCallback(
    (rest = '') => End_Points.Company_Workflows_Endpoint(companyId!, `${workflowId}${rest}`),
    [companyId, workflowId],
  );

  const request = useCallback(
    () => (companyId && workflowId ? http.get<Workflow_Detail>(path()) : null),
    [companyId, workflowId, path],
  );

  const reload = useCallback(async () => {
    const pending = request();
    if (!pending) return;
    try {
      const response = await pending;
      setWorkflow(response.data);
      setError(null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    let alive = true;
    request()
      ?.then((response) => {
        if (!alive) return;
        setWorkflow(response.data);
        setError(null);
      })
      .catch((reason: unknown) => alive && setError(getErrorMessage(reason)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [request]);

  const save = async (changes: Workflow_Changes) => {
    const response = await http.patch<Workflow_Detail>(path(), changes);
    setWorkflow(response.data);
    return response.data;
  };

  const setEnabled = async (enabled: boolean) => {
    const response = await http.post<Workflow_Detail>(path('/enabled'), { enabled });
    setWorkflow(response.data);
    return response.data;
  };

  // Com `data` (o «Correr com dados») o gatilho manual recebe esses campos
  const runNow = async (data?: Record<string, unknown>) =>
    (await http.post<{ id: string }>(path('/run'), data ? { data } : {})).data;

  // Corre o desenho (o guardado ou o que está no editor) sem escrever nada; com `nodeId` só até esse passo
  const simulate = async (
    graph: { nodes: Workflow_Node[]; edges: Workflow_Edge[] },
    data?: Record<string, unknown>,
    nodeId?: string,
  ) => {
    const body = { graph, ...(data ? { data } : {}), ...(nodeId ? { nodeId } : {}) };
    return (await http.post<Simulation_Result>(path('/simulate'), body)).data;
  };

  // «Testar passo»: só esse passo; os que escrevem, com `dryRun`, só mostram o que fariam
  const testNode = async (
    graph: { nodes: Workflow_Node[]; edges: Workflow_Edge[] },
    nodeId: string,
    inputs: Record<string, unknown>,
    dryRun: boolean,
  ) => (await http.post<Node_Test_Result>(path('/test-node'), { graph, nodeId, inputs, dryRun })).data;

  // O que cada passo deu da última vez que correu (as fichas de exemplo do editor)
  const samples = async () => (await http.get<Record<string, unknown>>(path('/samples'))).data;

  const remove = () => http.delete(path());

  const restore = async (versionId: string) => {
    const response = await http.post<Workflow_Detail>(path(`/versions/${versionId}/restore`));
    setWorkflow(response.data);
    return response.data;
  };

  const addMember = async (userId: string, role: Workflow_Role) => {
    await http.post<Workflow_Member>(path('/members'), { userId, role });
    await reload();
  };

  const updateMember = async (memberId: string, role: Workflow_Role) => {
    await http.patch(path(`/members/${memberId}`), { role });
    await reload();
  };

  const removeMember = async (memberId: string) => {
    await http.delete(path(`/members/${memberId}`));
    await reload();
  };

  return {
    workflow,
    loading,
    error,
    reload,
    path,
    save,
    setEnabled,
    runNow,
    simulate,
    testNode,
    samples,
    remove,
    restore,
    addMember,
    updateMember,
    removeMember,
  };
};
