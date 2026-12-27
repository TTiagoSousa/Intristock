import { CompanyAsset } from 'src/generated/prisma/client/client';
import { CompanyAssetData } from '../repositories/company-asset-repository';

const day = (value: Date | null | undefined) => (value ? value.toISOString().slice(0, 10) : null);

/** Os campos de um ativo que entram no registo de alterações (as datas só com o dia). */
export function assetAuditFields(asset: CompanyAsset): Record<string, unknown> {
  return {
    name: asset.name,
    category: asset.category,
    acquisitionDate: day(asset.acquisitionDate),
    acquisitionValue: asset.acquisitionValue,
    depreciationRate: asset.depreciationRate,
    usefulLifeHours: asset.usefulLifeHours,
    residualValue: asset.residualValue,
    status: asset.status,
    disposedAt: day(asset.disposedAt),
    disposalValue: asset.disposalValue,
    itemId: asset.itemId,
    paymentId: asset.paymentId,
    notes: asset.notes,
  };
}

const ACQUISITION_FIELDS = ['acquisitionDate', 'acquisitionValue', 'currencyId', 'paymentId'] as const;
const DISPOSAL_FIELDS = ['status', 'disposedAt', 'disposalValue'] as const;

/**
 * As datas que uma alteração a um ativo toca, para o fecho de períodos: mexer na aquisição (a
 * data, o valor, a compra) toca a data de aquisição de antes e a de depois; mexer na saída (o
 * estado, a data, o valor) toca a do abate ou venda de antes e a de depois. O nome, as notas e
 * o resto não tocam nenhuma.
 */
export function assetLockDates(
  asset: Pick<CompanyAsset, 'acquisitionDate' | 'disposedAt'>,
  data: CompanyAssetData,
): Date[] {
  const dates: Date[] = [];
  if (ACQUISITION_FIELDS.some((field) => data[field] !== undefined)) {
    dates.push(asset.acquisitionDate);
    if (data.acquisitionDate) dates.push(data.acquisitionDate);
  }
  if (DISPOSAL_FIELDS.some((field) => data[field] !== undefined)) {
    if (asset.disposedAt) dates.push(asset.disposedAt);
    if (data.disposedAt) dates.push(data.disposedAt);
  }
  return dates;
}
