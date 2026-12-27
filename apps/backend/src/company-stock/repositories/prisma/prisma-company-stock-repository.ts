import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CompanyStockRepository,
  StockBalancePage,
  StockCostMethodPreview,
  StockGuard,
  StockMovementData,
  StockMovementWithItem,
} from '../company-stock-repository';
import {
  CompanyStockMovement,
  Prisma,
} from 'src/generated/prisma/client/client';
import { recordCompanyAudit } from 'src/company/helpers/recordCompanyAudit';

const movementInclude = {
  item: { select: { id: true, name: true, stockUnit: true } },
};

/**
 * Tranca o stock de cada item (até ao fim da transação) e lê os movimentos
 * deles: duas saídas ao mesmo tempo esperam uma pela outra e a segunda já vê a
 * primeira. Os itens trancam-se sempre pela mesma ordem (o id), para dois
 * pedidos com os mesmos itens nunca ficarem à espera um do outro.
 */
export async function lockStockItems(
  tx: Prisma.TransactionClient,
  companyId: string,
  itemIds: string[],
): Promise<StockMovementWithItem[]> {
  const ids = [...new Set(itemIds)].sort();
  if (ids.length === 0) return [];

  for (const id of ids) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('stock:' || ${id}::text))`;
  }

  return tx.companyStockMovement.findMany({
    where: { companyId, itemId: { in: ids } },
    include: movementInclude,
  });
}

/** Corre o `guard` (se houver) com o stock dos itens dele trancado. */
export async function checkStockGuard(
  tx: Prisma.TransactionClient,
  companyId: string,
  guard: StockGuard | undefined,
) {
  if (!guard || guard.itemIds.length === 0) return;
  guard.check(await lockStockItems(tx, companyId, guard.itemIds));
}

// O saldo de cada item somado na base, com o custo médio ponderado móvel (o
// mesmo do `replayStockMovements`). O médio móvel é uma recorrência — cada
// entrada com custo faz médio = a × médio anterior + b, com a = Q/(Q+q) e
// b = q×custo/(Q+q), onde Q é o saldo antes dela (uma soma acumulada); com
// Q ≤ 0 recomeça no custo dela — e uma recorrência linear desenrola-se: o médio
// final é a soma de cada b vezes o produto dos a das entradas a seguir, desde o
// último recomeço (o produto pela exponencial da soma dos logaritmos).
//
// E o FIFO (o mesmo do `replayStockMovementsFifo`): as saídas gastam as entradas
// mais antigas, por isso o que fica em mão (Q) são sempre as últimas Q unidades
// que entraram. Cada entrada (ou acerto para cima) conta com a parte dela que cai
// nessas Q — a soma das de depois dela, de trás para a frente — ao custo dela
// (sem custo, o da última entrada com custo antes; nenhuma, 0).
interface BalanceItemRow {
  itemId: string;
  itemName: string;
  stockUnit: string | null;
  quantity: number;
  average: number;
  unitCost: number;
  value: number;
  averageValue: number;
  fifoValue: number;
  movements: number;
  lastMovementAt: string | null;
}

interface BalanceQueryRow {
  total: number;
  totalValue: number | null;
  totalValueAverage: number | null;
  totalValueFifo: number | null;
  items: BalanceItemRow[];
}

/**
 * As linhas do saldo (`r`: uma por item, com o valor pelos dois métodos e pelo
 * da empresa), para as leituras juntarem o que precisam por cima.
 */
const balanceCte = (companyId: string, day: string | null, method: string) => Prisma.sql`
  WITH m AS (
    SELECT "itemId", "occurredAt",
           quantity::float8 AS q,
           "unitCost"::float8 AS c,
           CASE WHEN type = 'out' THEN -ABS(quantity::float8) ELSE quantity::float8 END AS delta,
           (type = 'in' AND "unitCost" IS NOT NULL AND quantity > 0) AS costed,
           ROW_NUMBER() OVER (PARTITION BY "itemId" ORDER BY "occurredAt", "createdAt", id) AS rn
      FROM "CompanyStockMovement"
     WHERE "companyId" = ${companyId}
       AND (${day}::date IS NULL OR "occurredAt" <= ${day}::date)
  ),
  w AS (
    SELECT m.*,
           COALESCE(SUM(delta) OVER (PARTITION BY "itemId" ORDER BY rn
             ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS qb
      FROM m
  ),
  x AS (
    SELECT w.*, (costed AND qb <= 0) AS reset FROM w
  ),
  y AS (
    SELECT "itemId", "occurredAt", delta, costed,
           SUM(CASE WHEN reset THEN 1 ELSE 0 END) OVER (PARTITION BY "itemId" ORDER BY rn) AS seg,
           SUM(CASE WHEN costed AND NOT reset THEN LN(qb / (qb + q)) ELSE 0 END)
             OVER (PARTITION BY "itemId" ORDER BY rn) AS cl,
           CASE WHEN reset THEN c WHEN costed THEN q * c / (qb + q) END AS b
      FROM x
  ),
  z AS (
    SELECT y.*,
           MAX(seg) OVER (PARTITION BY "itemId") AS lastseg,
           MIN(cl) OVER (PARTITION BY "itemId") AS endcl
      FROM y
  ),
  g AS (
    SELECT z."itemId", i.name AS "itemName", i."stockUnit",
           SUM(delta) AS quantity,
           COALESCE(SUM(CASE WHEN costed AND seg = lastseg THEN b * EXP(endcl - cl) END), 0) AS average,
           COUNT(*)::int AS movements,
           MAX(z."occurredAt") AS "lastMovementAt"
      FROM z
      JOIN "CompanyItem" i ON i.id = z."itemId"
     GROUP BY z."itemId", i.name, i."stockUnit"
  ),
  fc AS (
    SELECT m."itemId", m.rn, m.delta, m.costed, m.c,
           COUNT(*) FILTER (WHERE m.costed) OVER (PARTITION BY m."itemId" ORDER BY m.rn) AS cg
      FROM m
  ),
  fl AS (
    SELECT fc."itemId", fc.rn, fc.delta,
           CASE WHEN fc.costed THEN fc.c
                WHEN fc.cg = 0 THEN 0
                ELSE FIRST_VALUE(fc.c) OVER (PARTITION BY fc."itemId", fc.cg ORDER BY fc.rn) END AS lc
      FROM fc
  ),
  fi AS (
    SELECT fl."itemId", fl.delta, COALESCE(fl.lc, 0) AS lc,
           SUM(fl.delta) OVER (PARTITION BY fl."itemId" ORDER BY fl.rn DESC ROWS UNBOUNDED PRECEDING) AS rq
      FROM fl
     WHERE fl.delta > 0
  ),
  fv AS (
    SELECT fi."itemId",
           SUM(GREATEST(0, LEAST(fi.delta, g.quantity - (fi.rq - fi.delta))) * fi.lc) AS fifo
      FROM fi
      JOIN g ON g."itemId" = fi."itemId"
     GROUP BY fi."itemId"
  ),
  r AS (
    SELECT g."itemId", g."itemName", g."stockUnit", g.quantity, g.average, g.movements, g."lastMovementAt",
           g.quantity * g.average AS "averageValue",
           COALESCE(fv.fifo, 0) AS "fifoValue",
           CASE WHEN ${method}::text = 'fifo' THEN COALESCE(fv.fifo, 0) ELSE g.quantity * g.average END AS value,
           CASE WHEN ${method}::text = 'fifo'
                THEN CASE WHEN g.quantity > 0 THEN COALESCE(fv.fifo, 0) / g.quantity ELSE 0 END
                ELSE g.average END AS "unitCost"
      FROM g
      LEFT JOIN fv ON fv."itemId" = g."itemId"
  )`;

const toBalanceRow = (item: BalanceItemRow) => ({
  itemId: item.itemId,
  itemName: item.itemName,
  stockUnit: item.stockUnit,
  quantity: Number(item.quantity),
  averageUnitCost: Number(item.unitCost),
  value: Number(item.value),
  averageValue: Number(item.averageValue),
  fifoValue: Number(item.fifoValue),
  movements: item.movements,
  lastMovementAt: item.lastMovementAt ? new Date(item.lastMovementAt) : null,
});

@Injectable()
export class PrismaCompanyStockRepository implements CompanyStockRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Com um `guard` (uma saída), a verificação do saldo e a escrita vão juntas,
  // com o stock do item trancado
  async create(
    data: StockMovementData,
    guard?: StockGuard,
    audit?: (tx: Prisma.TransactionClient, movement: StockMovementWithItem) => Promise<void>,
  ): Promise<StockMovementWithItem> {
    if (!guard && !audit) {
      return this.prisma.companyStockMovement.create({
        data: data as never,
        include: movementInclude,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      await checkStockGuard(tx, data.companyId, guard);
      const movement = await tx.companyStockMovement.create({
        data: data as never,
        include: movementInclude,
      });
      // O registo de alterações, na mesma transação
      if (audit) await audit(tx, movement);
      return movement;
    });
  }

  async createMany(data: StockMovementData[]): Promise<number> {
    const result = await this.prisma.companyStockMovement.createMany({ data: data as never });
    return result.count;
  }

  async findById(id: string): Promise<CompanyStockMovement | null> {
    return this.prisma.companyStockMovement.findUnique({ where: { id } });
  }

  /**
   * Uma página da lista, mais o total que existe.
   *
   * As duas coisas na mesma transação: com dois pedidos soltos, uma linha
   * criada a meio deixava o total a não bater com o que se mostra.
   */
  async findPageByCompanyId(
    companyId: string,
    pagination: { skip: number; take: number },
    itemId?: string,
  ) {
    const where = itemId ? { companyId, itemId } : { companyId };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.companyStockMovement.findMany({
        where,
        include: movementInclude,
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
        skip: pagination.skip,
        take: pagination.take,
      }),
      this.prisma.companyStockMovement.count({ where }),
    ]);

    return { items, total };
  }

  /**
   * Uma página do saldo (uma linha por item, pelo nome), o número de itens e o
   * valor de tudo, somados na base: a leitura não arrasta os movimentos todos.
   * Com `asOf` (YYYY-MM-DD), só os movimentos até esse dia, inclusive.
   */
  async findBalancePage(
    companyId: string,
    pagination: { skip: number; take: number },
    asOf?: string,
    // O método da empresa (`Company.stockCostMethod`): average ou fifo
    method = 'average',
  ): Promise<StockBalancePage> {
    const day = asOf ?? null;
    const [row] = await this.prisma.$queryRaw<BalanceQueryRow[]>`
      ${balanceCte(companyId, day, method)}
      SELECT (SELECT COUNT(*)::int FROM r) AS total,
             (SELECT SUM(ROUND(value::numeric, 2))::float8 FROM r) AS "totalValue",
             (SELECT SUM(ROUND("averageValue"::numeric, 2))::float8 FROM r) AS "totalValueAverage",
             (SELECT SUM(ROUND("fifoValue"::numeric, 2))::float8 FROM r) AS "totalValueFifo",
             (SELECT COALESCE(json_agg(p ORDER BY p."itemName", p."itemId"), '[]'::json) FROM (
                SELECT * FROM r ORDER BY "itemName", "itemId"
                 LIMIT ${pagination.take} OFFSET ${pagination.skip}
             ) p) AS items`;

    return {
      total: row?.total ?? 0,
      totalValue: Number((row?.totalValue ?? 0).toFixed(2)),
      totalValueAverage: Number((row?.totalValueAverage ?? 0).toFixed(2)),
      totalValueFifo: Number((row?.totalValueFifo ?? 0).toFixed(2)),
      items: (row?.items ?? []).map(toBalanceRow),
    };
  }

  /**
   * Os totais do stock de hoje pelos dois métodos e os `limit` itens cujo valor
   * mais muda de um para o outro (o que se mostra antes de trocar de método).
   */
  async findCostMethodPreview(companyId: string, limit: number): Promise<StockCostMethodPreview> {
    const [row] = await this.prisma.$queryRaw<BalanceQueryRow[]>`
      ${balanceCte(companyId, null, 'average')}
      SELECT (SELECT SUM(ROUND("averageValue"::numeric, 2))::float8 FROM r) AS "totalValueAverage",
             (SELECT SUM(ROUND("fifoValue"::numeric, 2))::float8 FROM r) AS "totalValueFifo",
             (SELECT COALESCE(json_agg(p), '[]'::json) FROM (
                SELECT * FROM r
                 WHERE ABS("averageValue" - "fifoValue") >= 0.005
                 ORDER BY ABS("averageValue" - "fifoValue") DESC, "itemName", "itemId"
                 LIMIT ${limit}
             ) p) AS items`;

    return {
      totalValueAverage: Number((row?.totalValueAverage ?? 0).toFixed(2)),
      totalValueFifo: Number((row?.totalValueFifo ?? 0).toFixed(2)),
      items: (row?.items ?? []).map((item) => {
        const balance = toBalanceRow(item);
        return {
          itemId: balance.itemId,
          itemName: balance.itemName,
          stockUnit: balance.stockUnit,
          quantity: Number(balance.quantity.toFixed(3)),
          averageValue: Number(balance.averageValue.toFixed(2)),
          fifoValue: Number(balance.fifoValue.toFixed(2)),
        };
      }),
    };
  }

  /**
   * Troca o método de custeio da empresa, com a linha do registo de alterações na
   * mesma transação. Os custos já congelados (vendas, produções) não mudam.
   */
  async setCostMethod(companyId: string, method: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const company = await tx.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { stockCostMethod: true, name: true },
      });
      if (company.stockCostMethod !== method) {
        await tx.company.update({
          where: { id: companyId },
          data: { stockCostMethod: method },
        });
        await recordCompanyAudit(tx, {
          companyId,
          userId,
          entity: 'company',
          entityId: companyId,
          action: 'update',
          label: company.name,
          before: { stockCostMethod: company.stockCostMethod },
          after: { stockCostMethod: method },
        });
      }
      return { before: company.stockCostMethod, after: method };
    });
  }

  // Usado antes de apagar o pagamento, para saber que itens é que ele mexeu
  async findAllByPaymentId(paymentId: string): Promise<StockMovementWithItem[]> {
    return this.prisma.companyStockMovement.findMany({
      where: { paymentId },
      include: movementInclude,
    });
  }

  // Usado quando o pagamento que gerou os movimentos é apagado
  async deleteByPayment(paymentId: string): Promise<void> {
    await this.prisma.companyStockMovement.deleteMany({ where: { paymentId } });
  }

  // Com um `guard` (sai uma entrada), a verificação e o apagar vão juntos
  async delete(
    id: string,
    guard?: StockGuard,
    audit?: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    if (!guard && !audit) {
      await this.prisma.companyStockMovement.delete({ where: { id } });
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const movement = await tx.companyStockMovement.findUnique({
        where: { id },
        select: { companyId: true },
      });
      if (!movement) return;
      await checkStockGuard(tx, movement.companyId, guard);
      await tx.companyStockMovement.delete({ where: { id } });
      if (audit) await audit(tx);
    });
  }
}
