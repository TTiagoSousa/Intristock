import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useAlert } from '../../Contexts/Alert_Context';
import { useAsyncRequest } from '../useAsyncRequest';
import { usePaginatedResource } from '../usePaginatedResource';

export const PRODUCTION_STATUSES = ['draft', 'completed', 'cancelled'] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

interface ProductionItemRef {
  id: string;
  name: string;
  slug: string;
  stockUnit: string | null;
}

// Uma linha da lista
export interface ProductionRow {
  id: string;
  date: string;
  status: ProductionStatus;
  // O Prisma serializa Decimal como string — nunca assumir number aqui
  outputQuantity: string;
  totalCost: string | null;
  unitCost: string | null;
  outputItem: ProductionItemRef;
  inputsCount: number;
  machinesCount: number;
}

// A decomposição do custo: a estimativa de um rascunho ou o congelado de uma concluída
export interface ProductionBreakdown {
  estimated: boolean;
  inputs: {
    itemId: string;
    itemName: string;
    stockUnit: string | null;
    quantity: number;
    unitCost: number;
    cost: number;
    available?: number;
  }[];
  machines: { assetId: string; assetName: string; hours: number; costPerHour: number | null; cost: number }[];
  inputsCost: number;
  machinesCost: number;
  laborCost: number;
  totalCost: number;
  unitCost: number;
  shortfalls: { itemId: string; itemName: string; stockUnit: string | null; available: number; requested: number }[];
  missingRates: string[];
}

export interface Production {
  id: string;
  companyId: string;
  date: string;
  status: ProductionStatus;
  outputItemId: string;
  outputQuantity: string;
  laborCost: string | null;
  totalCost: string | null;
  unitCost: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  outputItem: ProductionItemRef;
  createdBy: { id: string; fullName: string } | null;
  inputs: { id: string; itemId: string; quantity: number; item: ProductionItemRef }[];
  machines: { id: string; assetId: string; hours: number; asset: { id: string; name: string; usefulLifeHours: number | null } }[];
  breakdown: ProductionBreakdown | null;
  costMethod: 'average' | 'fifo';
}

export interface ProductionOptions {
  items: ProductionItemRef[];
  assets: { id: string; name: string; status: string; usefulLifeHours: number | null; costPerHour: number | null }[];
}

export interface ProductionPayload {
  date: string;
  outputItemId: string;
  outputQuantity: number;
  inputs: { itemId: string; quantity: number }[];
  machines: { assetId: string; hours: number }[];
  laborCost: number | null;
  notes: string | null;
}

// A lista, às páginas, com o filtro do estado
export const useCompanyProductions = (companyId: string | undefined, status?: string) => {
  const list = usePaginatedResource<ProductionRow>(
    companyId ? End_Points.Company_Productions_Endpoint(companyId) : undefined,
    { status: status || undefined },
  );

  return {
    productions: list.items,
    page: list.page,
    setPage: list.setPage,
    total: list.total,
    totalPages: list.totalPages,
    pageSize: list.pageSize,
    loading: list.loading,
    loadingPage: list.loadingPage,
    refresh: list.refresh,
  };
};

// Os itens de stock e as máquinas que o formulário escolhe
export const useProductionOptions = (companyId: string | undefined) => {
  const [options, setOptions] = useState<ProductionOptions>({ items: [], assets: [] });
  const { loading, run } = useAsyncRequest(true);

  useEffect(() => {
    if (!companyId) return;
    void run(() => http.get<ProductionOptions>(End_Points.Company_Production_Options_Endpoint(companyId))).then(
      (response) => {
        if (response) setOptions(response.data);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  return { ...options, loading };
};

// Uma produção (com a decomposição do custo) e o que se lhe faz
export const useCompanyProduction = (companyId: string | undefined, productionId: string | undefined) => {
  const [production, setProduction] = useState<Production | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(Boolean(productionId));
  const { run } = useAsyncRequest();
  const { setAlert } = useAlert();
  const { t } = useTranslation();

  const load = useCallback(
    () =>
      companyId && productionId
        ? http
            .get<Production>(End_Points.Company_Production_Endpoint(companyId, productionId))
            .then(({ data }) => {
              setProduction(data);
              setNotFound(false);
            })
            .catch(() => setNotFound(true))
            .finally(() => setLoading(false))
        : Promise.resolve(),
    [companyId, productionId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const notify = (key: string) => setAlert({ open: true, message: t(key), type: 'success' });

  const create = async (payload: ProductionPayload) => {
    if (!companyId) return undefined;
    const response = await run(() =>
      http.post<{ id: string }>(End_Points.Company_Productions_Endpoint(companyId), payload),
    );
    if (response) notify('production.created');
    return response?.data;
  };

  const update = async (payload: Partial<ProductionPayload>) => {
    if (!companyId || !productionId) return false;
    const response = await run(() =>
      http.patch(End_Points.Company_Production_Endpoint(companyId, productionId), payload),
    );
    if (response) {
      notify('production.saved');
      await load();
    }
    return Boolean(response);
  };

  const action = async (path: 'complete' | 'cancel', message: string) => {
    if (!companyId || !productionId) return false;
    const response = await run(() =>
      http.post(`${End_Points.Company_Production_Endpoint(companyId, productionId)}/${path}`),
    );
    if (response) {
      notify(message);
      await load();
    }
    return Boolean(response);
  };

  const remove = async () => {
    if (!companyId || !productionId) return false;
    const response = await run(() => http.delete(End_Points.Company_Production_Endpoint(companyId, productionId)));
    if (response) notify('production.deleted');
    return Boolean(response);
  };

  return {
    production,
    loading,
    notFound,
    refresh: load,
    create,
    update,
    complete: () => action('complete', 'production.completed'),
    cancel: () => action('cancel', 'production.cancelled'),
    remove,
  };
};
