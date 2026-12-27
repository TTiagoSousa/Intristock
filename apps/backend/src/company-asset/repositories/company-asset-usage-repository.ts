import {
  CompanyAsset,
  CompanyAssetUsage,
} from 'src/generated/prisma/client/client';

// Uma linha das horas de uma máquina, com a produção de onde veio (se veio)
export type AssetUsageRow = CompanyAssetUsage & {
  production: {
    id: string;
    status: string;
    outputItem: { id: string; name: string };
  } | null;
};

export interface AssetUsageData {
  date: Date;
  hours: number;
  note: string | null;
}

// Quem grava e para que empresa, para o registo de alterações
export interface AssetUsageActor {
  companyId: string;
  userId: string;
  assetName: string;
}

export interface CompanyAssetUsageRepository {
  findPage(
    assetId: string,
    pagination: { skip: number; take: number },
  ): Promise<{ items: AssetUsageRow[]; total: number }>;
  sumHours(assetId: string): Promise<{ manual: number; production: number }>;
  findById(id: string): Promise<CompanyAssetUsage | null>;
  findAsset(id: string): Promise<CompanyAsset | null>;
  create(
    assetId: string,
    data: AssetUsageData,
    actor: AssetUsageActor,
  ): Promise<CompanyAssetUsage>;
  update(
    id: string,
    data: Partial<AssetUsageData>,
    actor: AssetUsageActor,
  ): Promise<CompanyAssetUsage>;
  delete(id: string, actor: AssetUsageActor): Promise<void>;
}
