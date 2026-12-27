import { Prisma } from 'src/generated/prisma/client/client';
import { StockMovementWithItem } from 'src/company-stock/repositories/company-stock-repository';

export const productionInclude = {
  outputItem: { select: { id: true, name: true, slug: true, stockUnit: true } },
  inputs: {
    include: {
      item: { select: { id: true, name: true, slug: true, stockUnit: true } },
    },
    orderBy: { id: 'asc' },
  },
  usage: {
    include: {
      asset: {
        select: {
          id: true,
          name: true,
          acquisitionValue: true,
          acquisitionDate: true,
          depreciationRate: true,
          residualValue: true,
          usefulLifeHours: true,
          disposedAt: true,
          disposalValue: true,
          status: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  },
  movements: { orderBy: { createdAt: 'asc' } },
  createdBy: { select: { id: true, fullName: true } },
} satisfies Prisma.CompanyProductionInclude;

export type ProductionWithRelations = Prisma.CompanyProductionGetPayload<{
  include: typeof productionInclude;
}>;

export type ProductionListRow = Prisma.CompanyProductionGetPayload<{
  include: {
    outputItem: {
      select: { id: true; name: true; slug: true; stockUnit: true };
    };
    _count: { select: { inputs: true; usage: true } };
  };
}>;

export interface ProductionDraftData {
  date: Date;
  outputItemId: string;
  outputQuantity: number;
  laborCost: number | null;
  notes: string | null;
}

export interface ProductionLines {
  inputs: { itemId: string; quantity: number }[];
  machines: { assetId: string; hours: number }[];
}

// Quem grava e o nome do registo (o item feito), para o registo de alterações
export interface ProductionActor {
  companyId: string;
  userId: string;
}

// O que concluir grava: as saídas das matérias-primas (com o custo congelado) e a
// entrada da peça feita ao custo dela
export interface ProductionCompletion {
  outs: { itemId: string; quantity: number; unitCost: number }[];
  totalCost: number;
  unitCost: number;
}

export interface CompanyProductionRepository {
  findPage(
    companyId: string,
    pagination: { skip: number; take: number },
    filters: { status?: string; itemId?: string },
  ): Promise<{ items: ProductionListRow[]; total: number }>;
  findById(id: string): Promise<ProductionWithRelations | null>;
  findItemMovements(
    companyId: string,
    itemIds: string[],
  ): Promise<StockMovementWithItem[]>;
  createDraft(
    data: ProductionDraftData,
    lines: ProductionLines,
    actor: ProductionActor,
  ): Promise<ProductionWithRelations>;
  updateDraft(
    id: string,
    data: Partial<ProductionDraftData>,
    lines: Partial<ProductionLines>,
    actor: ProductionActor,
  ): Promise<ProductionWithRelations>;
  complete(
    id: string,
    actor: ProductionActor,
    plan: (
      production: ProductionWithRelations,
      movements: StockMovementWithItem[],
    ) => ProductionCompletion,
  ): Promise<ProductionWithRelations>;
  undo(
    id: string,
    mode: 'cancel' | 'delete',
    actor: ProductionActor,
    check: (
      production: ProductionWithRelations,
      movements: StockMovementWithItem[],
    ) => void,
  ): Promise<void>;
}
