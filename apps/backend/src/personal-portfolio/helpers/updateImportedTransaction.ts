import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { CurrencyService } from 'src/currency/currency.service';
import { isoDay } from 'src/utils/dates';
import type { UpdateImportedTransactionDto } from '../dto/personal-portfolio.dto';
import type { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { POSITION_SIGN } from './portfolioLedger';

/**
 * Corrige uma linha que veio da corretora: o valor (o que a API não sabe, como os euros de uma compra com cartão) e as
 * notas. O valor pode vir noutra moeda e passa para a da linha pela cotação do dia dela: a posição continua toda numa
 * moeda (o custo médio e o realizado não misturam euros com dólares). A quantidade e a data não se mudam (vêm exatas e o
 * acerto com o saldo conta com elas). Fica `editedAt`: a sincronização já não lhe mexe.
 */
export async function updateImportedTransaction(
  userId: string,
  transactionId: string,
  dto: UpdateImportedTransactionDto,
  repository: PrismaPersonalPortfolioRepository,
  currencyService: CurrencyService,
) {
  const tx = await repository.findImportedTransaction(userId, transactionId);
  if (!tx) throw new NotFoundException('Transação não encontrada');

  const data: {
    amount?: number;
    price?: number | null;
    notes?: string | null;
  } = {};
  if (dto.notes !== undefined) data.notes = dto.notes?.trim() || null;
  if (dto.amount !== undefined) {
    // No dinheiro o valor é a própria quantidade: corrigi-lo seria mudar o saldo. Pelo tipo, não pelo ativo: a perna
    // de dinheiro de uma ordem e os dividendos da Trading 212 têm o ativo da ação
    if (tx.asset.subClass === 'cash' || !(tx.kind in POSITION_SIGN))
      throw new BadRequestException(
        'O valor de um movimento de dinheiro não se muda',
      );
    let amount = dto.amount;
    if (dto.currencyId && dto.currencyId !== tx.currency.id) {
      const from = await repository.findCurrency(dto.currencyId);
      if (!from) throw new NotFoundException('Moeda não encontrada');
      const day = isoDay(tx.date);
      const converter = await currencyService.converter(tx.currency, [
        { currency: from, day, hour: tx.rateHour },
      ]);
      amount = converter.convert(dto.amount, from, day, tx.rateHour);
    }
    const quantity = Number(tx.quantity);
    data.amount = Math.round(amount * 1e8) / 1e8;
    data.price =
      quantity > 0
        ? Math.round((amount / quantity) * 1e10) / 1e10
        : tx.price === null
          ? null
          : Number(tx.price);
  }
  if (!Object.keys(data).length)
    throw new BadRequestException('Nada para corrigir');
  await repository.editImportedTransaction(tx.id, data);
  return { updated: true };
}
