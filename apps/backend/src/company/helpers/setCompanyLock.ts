import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyRepository } from '../repositories/prisma/prisma-company-repository';
import { UpdateCompanyLockDto } from '../dto/update-company-lock.dto';
import { assertCompanyAccess } from './assertCompanyAccess';

const dayOf = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

/**
 * O dia até ao qual (inclusive) os períodos ficam fechados, ou `null` para reabrir: um dia válido
 * em `YYYY-MM-DD` e nunca à frente de hoje (UTC+14, como as transações à mão).
 */
export function parseLockDate(value: string | null | undefined, now = new Date()): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('Data inválida');
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('Data inválida');
  }
  const latest = new Date(now.getTime() + 14 * 3600_000).toISOString().slice(0, 10);
  if (value > latest) throw new BadRequestException('Não se fecha um período que ainda não chegou');
  return date;
}

/** Fechar ou reabrir os períodos da empresa (Empresa → Definições). Pede `settings.edit`. */
export async function setCompanyLock(
  userId: string,
  companyId: string,
  dto: UpdateCompanyLockDto,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes fechar períodos de uma empresa que não é tua',
    permission: 'settings.edit',
  });

  const lockedUntil = parseLockDate(dto.lockedUntil);
  if (dayOf(lockedUntil) === dayOf(company.lockedUntil)) return company;

  return companyRepository.setLockedUntil(companyId, lockedUntil, {
    companyId,
    userId,
    entity: 'company',
    entityId: companyId,
    action: 'update',
    label: company.name,
    before: { lockedUntil: dayOf(company.lockedUntil) },
  });
}
