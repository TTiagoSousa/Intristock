import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import type { Node_Type, Workflow_Options } from './workflowTypes';

const EMPTY: Workflow_Options = { repositories: [], projects: [], software: [], users: [], ownerId: '' };

/** Os tipos de nó (a paleta) e o que se escolhe nos campos (repositórios, projetos, contas). */
export const useWorkflowCatalog = (companyId: string | undefined) => {
  const [nodeTypes, setNodeTypes] = useState<Node_Type[]>([]);
  const [options, setOptions] = useState<Workflow_Options>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!companyId) return;
    let alive = true;
    Promise.all([
      http.get<Node_Type[]>(End_Points.Company_Workflows_Endpoint(companyId, 'nodes')),
      http.get<Workflow_Options>(End_Points.Company_Workflows_Endpoint(companyId, 'options')),
    ])
      .then(([types, data]) => {
        if (!alive) return;
        setNodeTypes(types.data);
        setOptions(data.data);
      })
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [companyId]);

  return { nodeTypes, options, loading };
};
