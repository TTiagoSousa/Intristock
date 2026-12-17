import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';

/**
 * Muda o nome de um portefólio manual. O nome continua único na pessoa, sem contar
 * maiúsculas (o próprio não conta: pode mudar só as maiúsculas). Os de uma corretora
 * (`source` api) têm o nome dela e não se mudam aqui.
 */
export async function renamePortfolio(
  userId: string,
  portfolioId: string,
  rawName: string,
  repository: PrismaPersonalPortfolioRepository,
) {
  const portfolio = await repository.findPortfolio(userId, portfolioId);
  if (!portfolio) throw new NotFoundException('Portefólio não encontrado');
  if (portfolio.source !== 'manual')
    throw new BadRequestException('Um portefólio de uma corretora não se muda à mão');
  const name = rawName.trim();
  if (!name) throw new BadRequestException('O nome é obrigatório');
  const same = await repository.findPortfolioByName(userId, name);
  if (same && same.id !== portfolioId) throw new ConflictException('Já tens um portefólio com esse nome');
  if (name !== portfolio.name) await repository.renamePortfolio(portfolioId, name);
}
