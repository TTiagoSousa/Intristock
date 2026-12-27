import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useAsyncRequest } from '../useAsyncRequest';

export interface CompanyAuditEvent {
  id: string;
  entity: string;
  entityId: string;
  action: 'create' | 'update' | 'delete' | 'status' | string;
  label: string | null;
  // { campo: [antes, depois] }
  changes: Record<string, [unknown, unknown]>;
  createdAt: string;
  user: { id: string; name: string } | null;
}

export interface CompanyAuditFilters {
  entity?: string;
  entityId?: string;
  userId?: string;
  from?: string;
  to?: string;
}

interface CompanyAuditPage {
  items: CompanyAuditEvent[];
  total: number;
  page: number;
  take: number;
  users: { id: string; name: string }[];
}

const clean = (filters: CompanyAuditFilters) =>
  Object.fromEntries(Object.entries(filters).filter(([, value]) => value));

/** O registo de alterações da empresa, às páginas de 20 (o servidor filtra),  */
export const useCompanyAudit = (companyId: string | undefined, filters: CompanyAuditFilters) => {
  const [data, setData] = useState<CompanyAuditPage | null>(null);
  const [page, setPage] = useState(1);
  const { loading, runLatest } = useAsyncRequest(true);
  const key = JSON.stringify(clean(filters));

  // Outro filtro: volta à primeira página
  const [seenKey, setSeenKey] = useState(key);
  if (key !== seenKey) {
    setSeenKey(key);
    setPage(1);
  }

  useEffect(() => {
    if (!companyId) return;
    void runLatest((signal) =>
      http.get<CompanyAuditPage>(End_Points.Company_Audit_Endpoint(companyId), {
        params: { ...clean(filters), page },
        signal,
      }),
    ).then((response) => {
      if (response) setData(response.data);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, key, page]);

  const take = data?.take ?? 20;
  const total = data?.total ?? 0;

  return {
    items: data?.items ?? [],
    users: data?.users ?? [],
    total,
    page,
    setPage,
    pageSize: take,
    totalPages: Math.max(1, Math.ceil(total / take)),
    loading: loading && !data,
  };
};
