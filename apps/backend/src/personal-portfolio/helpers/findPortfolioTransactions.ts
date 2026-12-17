import { NotFoundException } from '@nestjs/common';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';

/**
 * As transações de um portefólio da pessoa, das mais recentes. As importadas por uma ligação com
 * `fromDate`, só desse dia em diante (também as que foram para um portefólio manual).
 */
export async function findPortfolioTransactions(
  userId: string,
  portfolioId: string,
  repository: PrismaPersonalPortfolioRepository,
) {
  const portfolio = await repository.findPortfolio(userId, portfolioId);
  if (!portfolio) throw new NotFoundException('Portefólio não encontrado');
  const connections = await repository.findConnections(userId);
  const fromDates = new Map(connections.flatMap((c) => (c.fromDate ? [[c.id, c.fromDate] as const] : [])));
  return repository.findTransactions(portfolioId, fromDates);
}
