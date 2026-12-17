import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client/client';

// Uma linha importada por uma ligação, com o que é preciso para saber para onde vai
const IMPORTED_ROW = {
  id: true,
  portfolioId: true,
  assetId: true,
  currencyId: true,
  kind: true,
  date: true,
  externalAt: true,
  quantity: true,
  amount: true,
  externalId: true,
  externalType: true,
  allocationPinned: true,
  editedAt: true,
  asset: { select: { name: true, ticker: true, isin: true, subClass: true } },
  currency: { select: { shortCode: true } },
} satisfies Prisma.PersonalPortfolioTransactionSelect;

export type ImportedRow = Prisma.PersonalPortfolioTransactionGetPayload<{ select: typeof IMPORTED_ROW }>;

/** Para que portefólio vai o que uma ligação à corretora importa (`BrokerAllocation`) e as linhas dela. */
@Injectable()
export class PrismaBrokerAllocationRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Da mais antiga à mais recente: se houver duas para o mesmo ativo ou moeda (de antes do lock), a última ganha
  async findAllocations(connectionId: string) {
    return this.prisma.brokerAllocation.findMany({ where: { connectionId }, orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }] });
  }

  // Todas as linhas que a ligação importou, estejam onde estiverem
  async findImportedRows(connectionId: string): Promise<ImportedRow[]> {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: { connectionId, externalId: { not: null } },
      select: IMPORTED_ROW,
    });
  }

  // Uma linha importada da pessoa (pelo portefólio onde está)
  async findImportedRow(userId: string, connectionId: string, transactionId: string) {
    return this.prisma.personalPortfolioTransaction.findFirst({
      where: { id: transactionId, connectionId, portfolio: { userId } },
      select: IMPORTED_ROW,
    });
  }

  // Muda as linhas de portefólio, cada grupo de uma vez (o `updatedAt` sobe e o resumo em cache refaz-se)
  async moveRows(moves: Map<string, string[]>) {
    if (!moves.size) return;
    await this.prisma.$transaction(
      [...moves].map(([portfolioId, ids]) =>
        this.prisma.personalPortfolioTransaction.updateMany({ where: { id: { in: ids } }, data: { portfolioId } }),
      ),
    );
  }

  async setPinned(ids: string[], pinned: boolean) {
    await this.prisma.personalPortfolioTransaction.updateMany({
      where: { id: { in: ids } },
      data: { allocationPinned: pinned },
    });
  }

  async unpinAll(connectionId: string) {
    await this.prisma.personalPortfolioTransaction.updateMany({
      where: { connectionId, allocationPinned: true },
      data: { allocationPinned: false },
    });
  }

  // Grava (ou tira, sem portefólio) a escolha de um ativo ou de uma moeda
  async saveAllocation(
    connectionId: string,
    target: { assetId: string | null; currencyId: string | null },
    portfolioId: string | null,
  ) {
    await this.prisma.$transaction(async (tx) => {
      // O único (ligação, ativo, moeda) não trava os nulos (no Postgres dois NULL são diferentes): duas escolhas ao
      // mesmo tempo podiam deixar duas linhas. Uma de cada vez por ligação, até ao fim da transação
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`broker-allocation:${connectionId}`}::text))`;
      await tx.brokerAllocation.deleteMany({
        where: { connectionId, assetId: target.assetId, currencyId: target.currencyId },
      });
      if (portfolioId) await tx.brokerAllocation.create({ data: { connectionId, ...target, portfolioId } });
    });
  }

  // Os portefólios manuais da pessoa (para onde se pode mandar)
  async findManualPortfolios(userId: string) {
    return this.prisma.personalPortfolio.findMany({
      where: { userId, source: 'manual' },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  }

  async findManualPortfolio(userId: string, portfolioId: string) {
    return this.prisma.personalPortfolio.findFirst({
      where: { id: portfolioId, userId, source: 'manual' },
      select: { id: true, name: true },
    });
  }

  // Os nomes dos portefólios onde as linhas estão (manuais ou da corretora)
  async findPortfolioNames(ids: string[]) {
    if (!ids.length) return new Map<string, string>();
    const rows = await this.prisma.personalPortfolio.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}
