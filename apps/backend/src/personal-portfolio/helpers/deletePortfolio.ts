import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';

/** Apaga um portefólio manual vazio (criado por engano ou que ficou sem nada). */
export async function deletePortfolio(userId: string, portfolioId: string, repository: PrismaPersonalPortfolioRepository) {
  const portfolio = await repository.findPortfolio(userId, portfolioId);
  if (!portfolio) throw new NotFoundException('Portefólio não encontrado');
  if (portfolio.source !== 'manual') throw new BadRequestException('Um portefólio de uma corretora sai ao desligá-la');
  if (await repository.countPortfolioTransactions(portfolioId))
    throw new BadRequestException('Só se apaga um portefólio sem transações');
  await repository.deletePortfolio(portfolioId);
  return { deleted: true };
}
