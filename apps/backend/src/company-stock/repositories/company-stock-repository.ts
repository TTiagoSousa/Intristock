import { CompanyStockMovement } from 'src/generated/prisma/client/client';

export type StockMovementWithItem = CompanyStockMovement & {
  item: { id: string; name: string; stockUnit: string | null };
};

export interface StockMovementData {
  companyId: string;
  itemId: string;
  type: string;
  quantity: number;
  unitCost?: number | null;
  sourceType: string;
  paymentId?: string | null;
  occurredAt: Date;
  note?: string | null;
}

/**
 * O que se confirma com o stock trancado: `check` recebe os movimentos dos
 * `itemIds` (lidos já com o trinco de cada item, na mesma transação da escrita)
 * e lança para não deixar escrever. Pode acertar o que se vai gravar (o custo
 * de uma venda, que é o médio desse momento).
 */
export interface StockGuard {
  itemIds: string[];
  check: (movements: StockMovementWithItem[]) => void;
}

// Uma linha do saldo por item, já somada na base
export interface StockBalanceRow {
  itemId: string;
  itemName: string;
  stockUnit: string | null;
  quantity: number;
  // O custo por unidade pelo método da empresa: o médio ponderado móvel, ou no
  // FIFO o valor das camadas ÷ a quantidade
  averageUnitCost: number;
  // O valor do que está em mão pelo método da empresa
  value: number;
  // O valor pelos dois métodos (a pré-visualização de mudar de método)
  averageValue: number;
  fifoValue: number;
  movements: number;
  lastMovementAt: Date | null;
}

export interface StockBalancePage {
  items: StockBalanceRow[];
  total: number;
  // O valor de tudo, pelo método da empresa e pelos dois
  totalValue: number;
  totalValueAverage: number;
  totalValueFifo: number;
}

// O que muda no valor do stock ao trocar de método: os totais e os itens que mais mudam
export interface StockCostMethodPreview {
  totalValueAverage: number;
  totalValueFifo: number;
  items: {
    itemId: string;
    itemName: string;
    stockUnit: string | null;
    quantity: number;
    averageValue: number;
    fifoValue: number;
  }[];
}

export interface CompanyStockRepository {
  create(
    data: StockMovementData,
    guard?: StockGuard,
  ): Promise<StockMovementWithItem>;
  createMany(data: StockMovementData[]): Promise<number>;
  findById(id: string): Promise<CompanyStockMovement | null>;
  findBalancePage(
    companyId: string,
    pagination: { skip: number; take: number },
    asOf?: string,
    method?: string,
  ): Promise<StockBalancePage>;
  findCostMethodPreview(companyId: string, limit: number): Promise<StockCostMethodPreview>;
  setCostMethod(companyId: string, method: string, userId: string): Promise<{ before: string; after: string }>;
  findAllByPaymentId(paymentId: string): Promise<StockMovementWithItem[]>;
  deleteByPayment(paymentId: string): Promise<void>;
  delete(id: string, guard?: StockGuard): Promise<void>;
}
