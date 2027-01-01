import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaBankAccountRepository } from '../repositories/prisma/prisma-bank-account-repository';
import { PrismaCurrencyRepository } from 'src/currency/repositories/prisma/prisma-currency-repository';
import { PrismaPlatformRepository } from 'src/platform/repositories/prisma/prisma-platform-repository';
import { UpdateBankAccountDto } from '../dto/update-bank-account.dto';
import { BankAccountUpdateData } from '../repositories/bank-account-repository';

// Uma conta pessoal (sem empresa): só a muda quem a tem
export async function updateUserBankAccount(
  userId: string,
  bankAccountId: string,
  dto: UpdateBankAccountDto,
  bankAccountRepository: PrismaBankAccountRepository,
  currencyRepository: PrismaCurrencyRepository,
  platformRepository: PrismaPlatformRepository,
) {
  const account = await bankAccountRepository.findById(bankAccountId);

  // A de outra pessoa ou a de uma empresa responde como se não existisse
  if (!account || account.userId !== userId || account.companyId) {
    throw new NotFoundException('Conta bancária não encontrada');
  }

  const data: BankAccountUpdateData = {};

  if (dto.name !== undefined) data.name = dto.name;
  if (dto.initialBalance !== undefined)
    data.initialBalance = dto.initialBalance;
  if (dto.status !== undefined) data.status = dto.status;

  if (dto.iban !== undefined) {
    // Vazio limpa: um cartão ou uma plataforma podem não ter IBAN
    const iban = dto.iban.trim();

    if (iban && iban !== account.iban) {
      const existing = await bankAccountRepository.findByOwnerIban(
        { userId },
        iban,
      );

      if (existing && existing.id !== bankAccountId) {
        throw new ConflictException('Já tens uma conta com este IBAN');
      }
    }

    data.iban = iban || null;
  }

  if (dto.platformId !== undefined) {
    const platform = await platformRepository.findById(dto.platformId);

    if (!platform) throw new BadRequestException('Plataforma inválida');

    data.platformId = dto.platformId;
  }

  // A moeda só se corrige enquanto nada passou pela conta: os registos foram feitos
  // na moeda antiga e trocá-la não os converte
  if (dto.currencyId !== undefined && dto.currencyId !== account.currencyId) {
    const currency = await currencyRepository.findById(dto.currencyId);

    if (!currency) throw new BadRequestException('Moeda inválida');

    const used = await bankAccountRepository.countPersonalUsage(bankAccountId);

    if (used > 0) {
      throw new BadRequestException(
        `Esta conta já tem ${used} registo(s) — mudar a moeda alterava o que eles valem`,
      );
    }

    data.currencyId = dto.currencyId;
  }

  return bankAccountRepository.update(bankAccountId, data);
}
