import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';
import { SOFTWARE_PAYMENTS_PAGE_SIZE } from '../dto/software.dto';
import { assertSoftwareAccess } from './assertSoftwareAccess';
import { findSoftwareRecord } from './findSoftwareRecord';

/**
 * Os pagamentos de um software, às páginas (10, os mais recentes primeiro), com o valor na
 * moeda da empresa (`amount × exchangeRate`) e quantos são ao todo (para as páginas).
 */
export async function findSoftwarePayments(
  userId: string,
  companyId: string,
  idOrSlug: string,
  page: number | undefined,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.view',
  );
  const record = await findSoftwareRecord(companyId, idOrSlug, repository);
  const current = Math.max(1, page ?? 1);
  const pageSize = SOFTWARE_PAYMENTS_PAGE_SIZE;
  const { items, total } = await repository.findPayments(record.id, {
    skip: (current - 1) * pageSize,
    take: pageSize,
  });
  return {
    items: items.map((payment) => ({
      ...payment,
      companyAmount:
        Math.round(payment.amount * payment.exchangeRate * 100) / 100,
    })),
    total,
    page: current,
    pageSize,
  };
}
