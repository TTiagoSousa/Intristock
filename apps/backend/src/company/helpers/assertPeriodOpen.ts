import { ConflictException } from '@nestjs/common';
import { Prisma, PrismaClient } from 'src/generated/prisma/client/client';

type Db = Pick<PrismaClient, 'company'> | Prisma.TransactionClient;

const dayOf = (value: Date | string) => (typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10));

/**
 * O fecho de períodos (`Company.lockedUntil`): nenhuma data até esse dia (inclusive) se cria,
 * muda ou apaga. Recebe todas as datas que a operação toca — a de antes e a de depois numa
 * mudança — e recusa com 409 se alguma cair num período fechado.
 */
export const assertPeriodOpen = async (db: Db, companyId: string, dates: Array<Date | string | null | undefined>) => {
  const company = await db.company.findUnique({ where: { id: companyId }, select: { lockedUntil: true } });
  const lockedUntil = company?.lockedUntil ? dayOf(company.lockedUntil) : null;
  if (!lockedUntil) return;
  const closed = dates.filter((date): date is Date | string => !!date).find((date) => dayOf(date) <= lockedUntil);
  if (closed) {
    throw new ConflictException({
      code: 'PERIOD_LOCKED',
      message: `O período até ${lockedUntil} está fechado`,
      lockedUntil,
    });
  }
};
