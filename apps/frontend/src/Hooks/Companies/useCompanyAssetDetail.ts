import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useAlert } from '../../Contexts/Alert_Context';
import { useAsyncRequest } from '../useAsyncRequest';
import { usePaginatedResource } from '../usePaginatedResource';
import type { CompanyAsset } from './useCompanyAssets';

// O uso da máquina face à vida útil em horas, calculado no backend
export interface AssetUsageSummary {
  hoursUsed: number;
  usefulLifeHours: number | null;
  hoursLeft: number | null;
  usedPct: number | null;
  overLife: boolean;
  costPerHour: number | null;
  costConsumed: number | null;
  manualHours: number;
  productionHours: number;
}

export type CompanyAssetDetail = CompanyAsset & { usage: AssetUsageSummary };

export interface AssetUsageRow {
  id: string;
  date: string;
  // O Prisma serializa Decimal como string
  hours: string;
  note: string | null;
  productionId: string | null;
  production: { id: string; status: string; outputItem: { id: string; name: string } } | null;
}

export interface DepreciationScheduleRow {
  year: number;
  months: number;
  opening: number;
  charge: number;
  accumulated: number;
  closing: number;
  projected: boolean;
}

export interface DepreciationSchedule {
  depreciable: number;
  annualCharge: number;
  rows: DepreciationScheduleRow[];
}

export interface AssetUsagePayload {
  date: string;
  hours: number;
  note?: string | null;
}

// A página de um ativo: a ficha com o uso, as horas às páginas e o mapa de amortizações
export const useCompanyAssetDetail = (companyId: string | undefined, assetId: string | undefined) => {
  const [asset, setAsset] = useState<CompanyAssetDetail | null>(null);
  const [schedule, setSchedule] = useState<DepreciationSchedule | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const { run } = useAsyncRequest();
  const { setAlert } = useAlert();
  const { t } = useTranslation();

  const usage = usePaginatedResource<AssetUsageRow>(
    companyId && assetId ? End_Points.Company_Asset_Usage_Endpoint(companyId, assetId) : undefined,
  );

  const load = useCallback(
    () =>
      companyId && assetId
        ? Promise.all([
            http.get<CompanyAssetDetail>(End_Points.Company_Asset_Endpoint(companyId, assetId)),
            http.get<DepreciationSchedule>(End_Points.Company_Asset_Schedule_Endpoint(companyId, assetId)),
          ])
            .then(([detail, plan]) => {
              setAsset(detail.data);
              setSchedule(plan.data);
              setNotFound(false);
            })
            .catch(() => setNotFound(true))
            .finally(() => setLoading(false))
        : Promise.resolve(),
    [companyId, assetId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Mexer nas horas muda os totais da ficha e a lista
  const refreshAll = async () => {
    await Promise.all([load(), usage.refresh()]);
  };

  const saveUsage = async (payload: AssetUsagePayload, usageId?: string) => {
    if (!companyId || !assetId) return false;
    const response = await run(() =>
      usageId
        ? http.patch(End_Points.Company_Asset_Usage_Item_Endpoint(companyId, assetId, usageId), payload)
        : http.post(End_Points.Company_Asset_Usage_Endpoint(companyId, assetId), payload),
    );
    if (response) {
      setAlert({ open: true, message: t(usageId ? 'production.usage.updated' : 'production.usage.created'), type: 'success' });
      await refreshAll();
    }
    return Boolean(response);
  };

  const deleteUsage = async (usageId: string) => {
    if (!companyId || !assetId) return false;
    const response = await run(() =>
      http.delete(End_Points.Company_Asset_Usage_Item_Endpoint(companyId, assetId, usageId)),
    );
    if (response) {
      setAlert({ open: true, message: t('production.usage.deleted'), type: 'success' });
      await refreshAll();
    }
    return Boolean(response);
  };

  return {
    asset,
    schedule,
    loading,
    notFound,
    usage: usage.items,
    usagePage: usage.page,
    setUsagePage: usage.setPage,
    usageTotal: usage.total,
    usageTotalPages: usage.totalPages,
    pageSize: usage.pageSize,
    saveUsage,
    deleteUsage,
  };
};
