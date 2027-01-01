import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaBankAccountRepository } from '../repositories/prisma/prisma-bank-account-repository';

export async function deleteUserBankAccount(
  userId: string,
  bankAccountId: string,
  bankAccountRepository: PrismaBankAccountRepository,
) {
  const account = await bankAccountRepository.findById(bankAccountId);

  if (!account || account.userId !== userId || account.companyId) {
    throw new NotFoundException('Conta bancária não encontrada');
  }

  // Com registos não se apaga (ficavam a apontar para o vazio): fecha-se
  const used = await bankAccountRepository.countPersonalUsage(bankAccountId);

  if (used > 0) {
    throw new BadRequestException(
      `Esta conta tem ${used} registo(s) associados e não pode ser apagada — fecha-a em vez disso`,
    );
  }

  await bankAccountRepository.delete(bankAccountId);
}
